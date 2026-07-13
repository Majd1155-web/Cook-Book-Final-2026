"use client";

import Link from "next/link";
import { signIn } from "next-auth/react";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { APP_NAME, APP_TAGLINE } from "@/lib/config";

function LoginForm() {
  const params = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  // NextAuth redirects back here with ?error=... when credentials fail.
  const authError = params.get("error");
  const [error, setError] = useState<string | null>(
    authError ? "That email and password don't match an account." : null
  );

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    // Server-driven flow: the auth endpoint sets the session cookie and
    // issues the redirect in the same response — nothing client-side can
    // race, cache, or strand us on this screen.
    const raw = params.get("callbackUrl") ?? "/";
    const safe = raw.startsWith("/") && !raw.startsWith("//") ? raw : "/";
    await signIn("credentials", { email, password, callbackUrl: safe });
  }

  const [first, ...rest] = APP_NAME.split("&");

  return (
    <div className="flex min-h-[88vh] items-center justify-center">
      <div className="rise w-full max-w-sm">
        <div className="mb-10 text-center">
          <p className="eyebrow mb-4">Welcome back</p>
          <h1 className="font-display text-5xl font-semibold tracking-tight">
            {rest.length ? (
              <>
                {first.trim()}{" "}
                <span className="italic text-terracotta">&amp;</span>{" "}
                {rest.join("&").trim()}
              </>
            ) : (
              APP_NAME
            )}
          </h1>
          <p className="mt-3 text-sm text-ink-soft">{APP_TAGLINE}</p>
        </div>

        <form onSubmit={onSubmit} className="card space-y-4 p-7">
          <div>
            <label className="label" htmlFor="email">Email</label>
            <input
              id="email"
              type="email"
              required
              autoFocus
              autoComplete="email"
              className="input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div>
            <label className="label" htmlFor="password">Password</label>
            <input
              id="password"
              type="password"
              required
              autoComplete="current-password"
              className="input"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          {error && (
            <p className="rounded-xl bg-terracotta-wash px-3.5 py-2.5 text-sm text-terracotta-deep">
              {error}
            </p>
          )}
          <button type="submit" disabled={busy} className="btn-primary w-full !py-3">
            {busy ? "Opening the kitchen…" : "Into the kitchen"}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-ink-soft">
          New here?{" "}
          <Link href="/signup" className="font-semibold text-terracotta hover:underline">
            Create an account
          </Link>{" "}
          — start your own kitchen or join one with an invite code.
        </p>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
