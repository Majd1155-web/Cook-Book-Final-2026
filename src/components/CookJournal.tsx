"use client";

/**
 * The kitchen diary: every time you actually cook a recipe, log it —
 * a rating, a note, maybe the victory photo. The book remembers.
 */
import Image from "next/image";
import { useRef, useState, useTransition } from "react";
import { deleteCookLog, logCook } from "@/lib/actions";
import { timeAgo } from "@/lib/format";
import { IconCamera, IconFlame, IconTrash, IconX } from "./Icons";

export interface CookLogData {
  id: string;
  rating: number;
  note: string;
  photoUrl: string | null;
  cookedAt: string; // ISO
  user: { id: string; name: string };
}

export default function CookJournal({
  recipeId,
  currentUserId,
  logs,
  autoOpen = false,
}: {
  recipeId: string;
  currentUserId: string;
  logs: CookLogData[];
  autoOpen?: boolean;
}) {
  const [open, setOpen] = useState(autoOpen);
  const [rating, setRating] = useState(5);
  const [note, setNote] = useState("");
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const fileRef = useRef<HTMLInputElement>(null);

  const count = logs.length;
  const last = count ? timeAgo(new Date(logs[0].cookedAt)) : null;

  async function onPickFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setUploadError(null);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/upload", { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Upload failed");
      setPhotoUrl(data.url);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  function submit() {
    startTransition(async () => {
      await logCook(recipeId, rating, note, photoUrl);
      setOpen(false);
      setNote("");
      setPhotoUrl(null);
      setRating(5);
    });
  }

  return (
    <section>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-2xl font-semibold tracking-tight">
          Kitchen diary
          {count > 0 && (
            <span className="ml-2 align-middle text-sm font-normal text-ink-faint">
              cooked {count}× · last {last}
            </span>
          )}
        </h2>
        {!open && (
          <button className="btn-primary !px-4 !py-2 !text-sm" onClick={() => setOpen(true)}>
            <IconFlame size={15} /> We made this
          </button>
        )}
      </div>

      {open && (
        <div className="rise card mb-5 space-y-4 p-5">
          <div className="flex items-center justify-between">
            <p className="font-display text-lg font-semibold italic">How did it go?</p>
            <button className="btn-icon !h-8 !w-8" onClick={() => setOpen(false)}>
              <IconX size={14} />
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                onClick={() => setRating(n)}
                aria-label={`${n} flames`}
                className={`transition-all duration-150 active:scale-75 ${
                  n <= rating ? "text-terracotta" : "text-line hover:text-terracotta/50"
                }`}
              >
                <IconFlame size={26} {...(n <= rating ? { fill: "currentColor" } : {})} />
              </button>
            ))}
            <span className="ml-2 text-xs text-ink-faint">
              {["", "never again", "meh", "solid", "great", "new favorite"][rating]}
            </span>
          </div>

          <textarea
            className="input min-h-[64px] resize-y"
            placeholder="“Doubled the garlic. No regrets.”"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={2}
          />

          <div className="flex flex-wrap items-center gap-3">
            {photoUrl ? (
              <div className="relative h-20 w-28 overflow-hidden rounded-xl shadow-warm">
                <Image src={photoUrl} alt="Cooked dish" fill className="object-cover" sizes="112px" />
                <button
                  className="absolute right-1 top-1 rounded-full bg-ink/70 p-1 text-cream"
                  onClick={() => setPhotoUrl(null)}
                >
                  <IconX size={11} />
                </button>
              </div>
            ) : (
              <button
                className="btn-ghost !text-xs"
                onClick={() => fileRef.current?.click()}
                disabled={uploading}
              >
                <IconCamera size={14} /> {uploading ? "Uploading…" : "Victory photo (optional)"}
              </button>
            )}
            <input ref={fileRef} type="file" accept="image/*" capture="environment" hidden onChange={onPickFile} />
            {uploadError && <p className="text-xs text-terracotta-deep">{uploadError}</p>}
            <button className="btn-primary ml-auto" onClick={submit} disabled={pending}>
              {pending ? "Saving…" : "Add to diary"}
            </button>
          </div>
        </div>
      )}

      {count > 0 && (
        <ul className="space-y-3">
          {logs.map((log) => (
            <li key={log.id} className="card group flex gap-4 p-4">
              {log.photoUrl && (
                <div className="relative h-20 w-24 shrink-0 overflow-hidden rounded-xl">
                  <Image src={log.photoUrl} alt="" fill className="object-cover" sizes="96px" />
                </div>
              )}
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-3">
                  <p className="text-sm">
                    <span className="font-semibold">{log.user.name}</span>{" "}
                    <span className="text-xs text-ink-faint">{timeAgo(new Date(log.cookedAt))}</span>
                  </p>
                  {log.user.id === currentUserId && (
                    <button
                      className="text-ink-faint opacity-0 transition-all hover:text-terracotta group-hover:opacity-100"
                      title="Delete entry"
                      onClick={() => startTransition(() => deleteCookLog(log.id))}
                    >
                      <IconTrash size={14} />
                    </button>
                  )}
                </div>
                <div className="mt-1 flex gap-0.5 text-terracotta">
                  {Array.from({ length: log.rating }).map((_, i) => (
                    <IconFlame key={i} size={13} fill="currentColor" />
                  ))}
                </div>
                {log.note && (
                  <p className="mt-1.5 whitespace-pre-wrap text-[15px] leading-relaxed">{log.note}</p>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
