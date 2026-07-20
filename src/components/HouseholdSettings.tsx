"use client";

import { useState, useTransition } from "react";
import { regenerateInviteCode, renameHousehold } from "@/lib/actions";
import { IconCheck, IconPencil, IconSparkle } from "./Icons";

export default function HouseholdSettings({
  name,
  inviteCode,
  isOwner,
}: {
  name: string;
  inviteCode: string;
  isOwner: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [newName, setNewName] = useState(name);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const [copiedMsg, setCopiedMsg] = useState(false);

  /** Copies exactly the code — what gets pasted into the signup field. */
  async function copyCode() {
    try {
      await navigator.clipboard.writeText(inviteCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard unavailable */
    }
  }

  /** Optional share text for messaging apps. */
  async function copyInviteMessage() {
    try {
      await navigator.clipboard.writeText(
        `Join my kitchen — sign up and enter invite code ${inviteCode}`
      );
      setCopiedMsg(true);
      setTimeout(() => setCopiedMsg(false), 2000);
    } catch {
      /* clipboard unavailable */
    }
  }

  return (
    <div data-tour="household-invite" className="card space-y-5 p-6">
      <div>
        <p className="label">Kitchen name</p>
        {editing ? (
          <div className="flex gap-2">
            <input className="input flex-1" maxLength={60} value={newName} onChange={(e) => setNewName(e.target.value)} />
            <button
              className="btn-primary !px-4"
              disabled={pending}
              onClick={() =>
                startTransition(async () => {
                  const res = await renameHousehold(newName);
                  if (res?.error) setError(res.error);
                  else setEditing(false);
                })
              }
            >
              Save
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <p className="font-display text-2xl font-semibold">{name}</p>
            {isOwner && (
              <button className="btn-icon !h-8 !w-8" title="Rename" onClick={() => setEditing(true)}>
                <IconPencil size={13} />
              </button>
            )}
          </div>
        )}
      </div>

      <div>
        <p className="label">Invite code</p>
        <div className="flex flex-wrap items-center gap-3">
          <code className="rounded-xl border border-line bg-paper px-4 py-2 font-mono text-xl tracking-[0.3em]">
            {inviteCode}
          </code>
          <button className="btn-primary !px-4 !py-2 !text-xs" onClick={copyCode}>
            {copied ? <><IconCheck size={13} /> Copied</> : "Copy code"}
          </button>
          <button className="btn-ghost !px-4 !py-2 !text-xs" onClick={copyInviteMessage}>
            {copiedMsg ? <><IconCheck size={13} /> Copied</> : "Copy invite message"}
          </button>
          {isOwner && (
            <button
              className="btn-ghost !px-4 !py-2 !text-xs"
              disabled={pending}
              title="Old code stops working immediately"
              onClick={() =>
                startTransition(async () => {
                  const res = await regenerateInviteCode();
                  if (res?.error) setError(res.error);
                })
              }
            >
              <IconSparkle size={13} /> New code
            </button>
          )}
        </div>
        <p className="mt-2 text-xs text-ink-faint">
          Anyone who signs up with this code joins your kitchen and shares all recipes, plans, and
          lists. Rotate it if it leaks.
        </p>
      </div>

      {error && <p className="text-sm text-terracotta-deep">{error}</p>}
    </div>
  );
}
