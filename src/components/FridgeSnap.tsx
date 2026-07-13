"use client";

/**
 * Fridge Snap: photograph your fridge/pantry/groceries and let AI vision
 * read what's there — confirm the list, one tap fills the pantry.
 */
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { addManyPantry } from "@/lib/actions";
import { IconCamera, IconCheck, IconSparkle, IconX } from "./Icons";

const LOADING_LINES = [
  "Peering into the fridge…",
  "Squinting at the top shelf…",
  "Naming what it sees…",
];

/** Downscale to ≤1280px JPEG so uploads stay quick on kitchen wifi. */
async function compressImage(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.8);
}

export default function FridgeSnap() {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [loadingLine, setLoadingLine] = useState(0);
  const [detected, setDetected] = useState<string[] | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [added, setAdded] = useState<number | null>(null);
  const [pending, startTransition] = useTransition();

  async function onPickFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setError(null);
    setDetected(null);
    setAdded(null);
    const ticker = setInterval(() => setLoadingLine((n) => (n + 1) % LOADING_LINES.length), 1600);
    try {
      const imageDataUrl = await compressImage(file);
      const res = await fetch("/api/ai/vision", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageDataUrl }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Couldn't read the photo");
      if (!data.ingredients.length) {
        setError("Couldn't spot any ingredients — try a brighter, closer shot.");
      } else {
        setDetected(data.ingredients);
        setSelected(new Set(data.ingredients));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't read the photo");
    } finally {
      clearInterval(ticker);
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  function toggle(name: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
  }

  function confirm() {
    const names = Array.from(selected);
    startTransition(async () => {
      const res = await addManyPantry(names);
      setAdded(res.added);
      setDetected(null);
      router.refresh();
    });
  }

  return (
    <div data-tour="fridge-snap" className="card overflow-hidden">
      <div className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center">
        <div className="flex-1">
          <p className="eyebrow flex items-center gap-1.5">
            <IconSparkle size={13} /> Fridge snap
          </p>
          <p className="mt-1 text-sm text-ink-soft">
            Photograph your fridge, pantry shelf, or grocery haul — AI reads what's there and fills
            your pantry.
          </p>
        </div>
        <button
          className="btn-primary shrink-0"
          onClick={() => fileRef.current?.click()}
          disabled={busy}
        >
          <IconCamera size={16} />
          {busy ? LOADING_LINES[loadingLine] : "Snap or upload"}
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          capture="environment"
          hidden
          onChange={onPickFile}
        />
      </div>

      {error && <p className="border-t border-line-soft px-5 py-3 text-sm text-terracotta-deep">{error}</p>}

      {added !== null && (
        <p className="rise border-t border-line-soft bg-olive-wash/60 px-5 py-3 text-sm text-olive-deep">
          <IconCheck size={14} className="mr-1 inline" /> {added} ingredient{added === 1 ? "" : "s"} added
          to the pantry.
        </p>
      )}

      {detected && (
        <div className="rise space-y-4 border-t border-line-soft bg-paper-deep/30 p-5">
          <p className="text-sm text-ink-soft">
            Here's what I can see — tap to deselect anything wrong, then confirm.
          </p>
          <div className="flex flex-wrap gap-2">
            {detected.map((name) => {
              const on = selected.has(name);
              return (
                <button
                  key={name}
                  onClick={() => toggle(name)}
                  className={`rounded-full border px-3.5 py-1.5 text-sm font-medium capitalize transition-all duration-150 active:scale-95 ${
                    on
                      ? "border-olive bg-olive text-cream shadow-warm"
                      : "border-line bg-cream text-ink-faint line-through"
                  }`}
                >
                  {name}
                </button>
              );
            })}
          </div>
          <div className="flex gap-3">
            <button className="btn-primary" onClick={confirm} disabled={pending || selected.size === 0}>
              {pending ? "Adding…" : `Add ${selected.size} to pantry`}
            </button>
            <button className="btn-ghost" onClick={() => setDetected(null)}>
              <IconX size={14} /> Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
