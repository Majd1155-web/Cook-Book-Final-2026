import type { NextAuthOptions } from "next-auth";
import { getServerSession } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { redirect } from "next/navigation";
import { prisma } from "./db";

/** Session lifetime in seconds (default 10 hours, override via env). */
const SESSION_MAX_AGE =
  Math.max(1, Number(process.env.SESSION_MAX_AGE_HOURS) || 10) * 60 * 60;

export const authOptions: NextAuthOptions = {
  session: { strategy: "jwt", maxAge: SESSION_MAX_AGE },
  jwt: { maxAge: SESSION_MAX_AGE },
  pages: { signIn: "/login", error: "/login" },
  providers: [
    CredentialsProvider({
      name: "Email & password",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        try {
          const email = credentials?.email?.toLowerCase().trim();
          const password = credentials?.password;
          if (!email || !password) return null;
          const user = await prisma.user.findUnique({ where: { email } });
          if (!user) return null;
          const ok = await bcrypt.compare(password, user.passwordHash);
          if (!ok) return null;
          return {
            id: user.id,
            email: user.email,
            name: user.name,
            householdId: user.householdId,
            role: user.role,
          } as any;
        } catch (err) {
          // Surfaces DB problems (e.g. migrations not applied) in server logs
          // instead of a silent generic failure.
          console.error("[auth] authorize failed:", err);
          return null;
        }
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = (user as any).id;
        token.householdId = (user as any).householdId;
        token.role = (user as any).role;
      } else if (!token.householdId && token.email) {
        // Token minted before the multi-tenant upgrade — hydrate it from the DB
        // so existing signed-in users aren't bounced to the login screen.
        try {
          const dbUser = (await prisma.user.findUnique({
            where: { email: token.email as string },
          })) as any;
          if (dbUser?.householdId) {
            token.id = dbUser.id;
            token.householdId = dbUser.householdId;
            token.role = dbUser.role;
          } else if (dbUser) {
            console.error(
              "[auth] User row has no householdId — your Prisma client or database is out of date. Run: npx prisma generate && npm run db:migrate, then restart."
            );
          }
        } catch (err) {
          console.error(
            "[auth] Session hydration failed — likely a stale Prisma client. Run: npx prisma generate && npm run db:migrate, then restart.",
            err
          );
        }
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id as string;
        session.user.householdId = token.householdId as string;
        session.user.role = token.role as string;
      }
      return session;
    },
  },
};

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  householdId: string;
  role: "OWNER" | "MEMBER";
}

/**
 * Returns the signed-in user (incl. householdId) or redirects to /login.
 * Self-healing: if the session cookie is valid but predates the multi-tenant
 * upgrade (no householdId in the token), we resolve the user from the DB
 * instead of bouncing — a login → home → login loop is structurally
 * impossible this way.
 */
export async function requireUser(): Promise<SessionUser> {
  const session = await getServerSession(authOptions);
  const u = session?.user as any;
  if (!u?.email && !u?.id) redirect("/login");

  if (u?.id && u?.householdId) {
    return {
      id: u.id,
      name: u.name ?? "Cook",
      email: u.email ?? "",
      householdId: u.householdId,
      role: u.role === "OWNER" ? "OWNER" : "MEMBER",
    };
  }

  // Valid session, incomplete token — hydrate from the database.
  const dbUser = (u?.email
    ? await prisma.user.findUnique({ where: { email: u.email as string } })
    : u?.id
      ? await prisma.user.findUnique({ where: { id: u.id as string } })
      : null) as any;
  if (!dbUser) redirect("/login");
  if (!dbUser.householdId) {
    // Fail loudly with the fix instead of looping back to the login screen.
    throw new Error(
      "Setup out of sync: the Prisma client or database predates the multi-tenant schema. " +
        "Stop the dev server, run 'npx prisma generate' and 'npm run db:migrate', then restart."
    );
  }
  return {
    id: dbUser.id,
    name: dbUser.name,
    email: dbUser.email,
    householdId: dbUser.householdId,
    role: dbUser.role === "OWNER" ? "OWNER" : "MEMBER",
  };
}
