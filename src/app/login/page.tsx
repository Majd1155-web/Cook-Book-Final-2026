"use client";

import { signIn } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { APP_NAME, APP_TAGLINE } from "@/lib/config";

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await signIn("credentials", { email, password, redirect: false });
    setBusy(false);
    if (res?.error) {
      setError("That email and password don't match our two accounts.");
      return;
    }
    router.push(params.get("callbackUrl") ?? "/");
    router.refresh();
  }

  const [first, ...rest] = APP_NAME.split("&");

  return (
    <div className="flex min-h-[88vh] items-center justify-center">
      <div className="rise w-full max-w-sm">
        <div className="mb-10 text-center">
          <p className="eyebrow mb-4">A cookbook for two</p>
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
            {busy ? "Checking…" : "Into the kitchen"}
          </button>
        </form>

        <p className="mt-6 text-center text-xs text-ink-faint">
          Accounts are created with <code>npm run db:seed</code> — no sign-ups here.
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
