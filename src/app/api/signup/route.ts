import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { makeInviteCode } from "@/lib/invite";

export const runtime = "nodejs";

const BodySchema = z.object({
  name: z.string().trim().min(1).max(60),
  email: z.string().trim().toLowerCase().email().max(200),
  password: z.string().min(8, "Password must be at least 8 characters").max(200),
  mode: z.enum(["create", "join"]),
  householdName: z.string().trim().max(60).optional(),
  inviteCode: z.string().trim().max(20).optional(),
});

export async function POST(req: Request) {
  try {
  if (process.env.ALLOW_SIGNUPS === "false") {
    return NextResponse.json(
      { error: "Sign-ups are currently closed. Ask a member for an invite." },
      { status: 403 }
    );
  }

  const parsed = BodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.errors[0]?.message ?? "Invalid details" },
      { status: 400 }
    );
  }
  const b = parsed.data;

  const existing = await prisma.user.findUnique({ where: { email: b.email } });
  if (existing) {
    return NextResponse.json(
      { error: "An account with that email already exists — sign in instead." },
      { status: 409 }
    );
  }

  const passwordHash = await bcrypt.hash(b.password, 12);

  if (b.mode === "create") {
    const name = b.householdName?.trim() || `${b.name}'s Kitchen`;
    await prisma.household.create({
      data: {
        name,
        inviteCode: makeInviteCode(),
        users: {
          create: { name: b.name, email: b.email, passwordHash, role: "OWNER" },
        },
      },
    });
    return NextResponse.json({ ok: true });
  }

  // join an existing kitchen
  const code = b.inviteCode?.trim().toUpperCase();
  if (!code) return NextResponse.json({ error: "Enter an invite code." }, { status: 400 });
  const household = await prisma.household.findUnique({ where: { inviteCode: code } });
  if (!household) {
    return NextResponse.json(
      { error: "That invite code doesn't match any kitchen — double-check it." },
      { status: 404 }
    );
  }
  await prisma.user.create({
    data: {
      name: b.name,
      email: b.email,
      passwordHash,
      householdId: household.id,
      role: "MEMBER",
    },
  });
  return NextResponse.json({ ok: true, householdName: household.name });
  } catch (err) {
    console.error("[signup] failed:", err);
    return NextResponse.json(
      { error: "Something went wrong creating the account — check the server logs (often a missing migration: npm run db:migrate)." },
      { status: 500 }
    );
  }
}
