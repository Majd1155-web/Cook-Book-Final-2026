"use client";

import Link from "next/link";
import { signIn } from "next-auth/react";
import { useState } from "react";
import { APP_NAME } from "@/lib/config";

export default function SignupPage() {
  const [mode, setMode] = useState<"create" | "join">("create");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [householdName, setHouseholdName] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, password, mode, householdName, inviteCode }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Sign-up failed");
      await signIn("credentials", { email, password, callbackUrl: "/" });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign-up failed");
      setBusy(false);
    }
  }

  const [first, ...rest] = APP_NAME.split("&");

  return (
    <div className="flex min-h-[88vh] items-center justify-center">
      <div className="rise w-full max-w-sm">
        <div className="mb-8 text-center">
          <p className="eyebrow mb-4">Every kitchen starts somewhere</p>
          <h1 className="font-display text-4xl font-semibold tracking-tight">
            {rest.length ? (
              <>
                {first.trim()} <span className="italic text-terracotta">&amp;</span>{" "}
                {rest.join("&").trim()}
              </>
            ) : (
              APP_NAME
            )}
          </h1>
        </div>

        <div className="mb-4 flex rounded-full border border-line bg-cream p-1 text-sm font-semibold">
          <button
            className={`flex-1 rounded-full py-2 transition-all ${
              mode === "create" ? "bg-terracotta text-cream shadow-warm" : "text-ink-soft"
            }`}
            onClick={() => setMode("create")}
          >
            Start a kitchen
          </button>
          <button
            className={`flex-1 rounded-full py-2 transition-all ${
              mode === "join" ? "bg-terracotta text-cream shadow-warm" : "text-ink-soft"
            }`}
            onClick={() => setMode("join")}
          >
            Join with a code
          </button>
        </div>

        <form onSubmit={onSubmit} className="card space-y-4 p-7">
          <div>
            <label className="label" htmlFor="name">Your name</label>
            <input id="name" required maxLength={60} className="input" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor="email">Email</label>
            <input id="email" type="email" required autoComplete="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor="password">Password</label>
            <input id="password" type="password" required minLength={8} autoComplete="new-password" className="input" value={password} onChange={(e) => setPassword(e.target.value)} />
            <p className="mt-1 text-[11px] text-ink-faint">At least 8 characters.</p>
          </div>

          {mode === "create" ? (
            <div className="rise">
              <label className="label" htmlFor="hh">Kitchen name</label>
              <input id="hh" maxLength={60} className="input" placeholder="The Daou Kitchen" value={householdName} onChange={(e) => setHouseholdName(e.target.value)} />
              <p className="mt-1 text-[11px] text-ink-faint">
                You'll get an invite code to share — everyone who joins shares the same recipes,
                plans, and lists.
              </p>
            </div>
          ) : (
            <div className="rise">
              <label className="label" htmlFor="code">Invite code</label>
              <input id="code" required maxLength={12} className="input font-mono uppercase tracking-[0.2em]" placeholder="ABCD2345" value={inviteCode} onChange={(e) => setInviteCode(e.target.value.toUpperCase())} />
              <p className="mt-1 text-[11px] text-ink-faint">
                Find it on the Household page of whoever invited you.
              </p>
            </div>
          )}

          {error && (
            <p className="rounded-xl bg-terracotta-wash px-3.5 py-2.5 text-sm text-terracotta-deep">
              {error}
            </p>
          )}
          <button type="submit" disabled={busy} className="btn-primary w-full !py-3">
            {busy ? "Setting the table…" : mode === "create" ? "Create my kitchen" : "Join the kitchen"}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-ink-soft">
          Already have an account?{" "}
          <Link href="/login" className="font-semibold text-terracotta hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
