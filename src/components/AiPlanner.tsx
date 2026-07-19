"use client";

/**
 * The AI meal planner: fills up to 20 days with a mix of the household's own
 * recipes and (at most six) newly invented ones, aligned to health targets.
 */
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { IconCheck, IconSparkle, IconX } from "./Icons";

const SLOT_LABELS = { BREAKFAST: "Breakfast", LUNCH: "Lunch", DINNER: "Dinner" } as const;
type SlotKey = keyof typeof SLOT_LABELS;

const WAIT_LINES = [
  "Reading your book and targets…",
  "Balancing the week's macros…",
  "Inventing a few new dishes…",
  "Filling the calendar…",
];

export default function AiPlanner({ hasProfile }: { hasProfile: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [days, setDays] = useState(20);
  const [slots, setSlots] = useState<Set<SlotKey>>(new Set<SlotKey>(["LUNCH", "DINNER"]));
  const [respectTargets, setRespectTargets] = useState(hasProfile);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [line, setLine] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    entriesCreated: number;
    newRecipes: string[];
    skippedOccupied: number;
    note: string | null;
  } | null>(null);

  useEffect(() => {
    if (!busy) return;
    const id = setInterval(() => setLine((n) => (n + 1) % WAIT_LINES.length), 2600);
    return () => clearInterval(id);
  }, [busy]);

  function toggleSlot(s: SlotKey) {
    setSlots((prev) => {
      const next = new Set(prev);
      if (next.has(s)) {
        if (next.size > 1) next.delete(s);
      } else next.add(s);
      return next;
    });
  }

  async function generate() {
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const res = await fetch("/api/ai/mealplan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ days, slots: Array.from(slots), notes, respectTargets }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Planning failed");
      setResult(data);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Planning failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div data-tour="plan-ai" className="card overflow-hidden">
      <button
        className="flex w-full items-center gap-3 p-5 text-left"
        onClick={() => setOpen(!open)}
      >
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-terracotta text-cream shadow-warm">
          <IconSparkle size={18} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-display text-lg font-semibold">Plan my next {days} days</span>
          <span className="block text-xs text-ink-soft">
            AI fills the calendar from your book — plus a few new dishes — matched to your targets.
          </span>
        </span>
        <span className="text-sm font-medium text-terracotta">{open ? "Close" : "Open"}</span>
      </button>

      {open && (
        <div className="rise space-y-4 border-t border-line-soft p-5">
          <div className="flex flex-wrap items-center gap-4">
            <div>
              <p className="label">Length</p>
              <div className="flex gap-1.5">
                {[7, 14, 20].map((d) => (
                  <button
                    key={d}
                    onClick={() => setDays(d)}
                    className={`rounded-full px-4 py-1.5 text-sm font-semibold transition-all ${
                      days === d ? "bg-terracotta text-cream shadow-warm" : "border border-line text-ink-soft"
                    }`}
                  >
                    {d} days
                  </button>
                ))}
              </div>
            </div>
            <div>
              <p className="label">Meals per day</p>
              <div className="flex gap-1.5">
                {(Object.keys(SLOT_LABELS) as SlotKey[]).map((s) => (
                  <button
                    key={s}
                    onClick={() => toggleSlot(s)}
                    className={`rounded-full px-3.5 py-1.5 text-sm font-medium transition-all ${
                      slots.has(s) ? "bg-olive text-cream shadow-warm" : "border border-line text-ink-soft"
                    }`}
                  >
                    {SLOT_LABELS[s]}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <input
            className="input"
            placeholder="Anything to consider? — budget-friendly · no fish · big Sunday cook…"
            value={notes}
            maxLength={300}
            onChange={(e) => setNotes(e.target.value)}
          />

          <button
            className={`flex w-full items-center gap-3 rounded-xl border px-4 py-3 text-left transition-colors ${
              hasProfile ? "border-line-soft bg-paper hover:border-olive" : "border-line-soft bg-paper opacity-60"
            }`}
            onClick={() => hasProfile && setRespectTargets(!respectTargets)}
            disabled={!hasProfile}
          >
            <span
              className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 transition-all ${
                respectTargets && hasProfile ? "border-olive bg-olive" : "border-line bg-cream"
              }`}
            >
              {respectTargets && hasProfile && <IconCheck size={12} className="text-cream" strokeWidth={3} />}
            </span>
            <span className="text-sm">
              Aim for my health targets
              <span className="block text-xs text-ink-faint">
                {hasProfile
                  ? "Days land near your calorie & protein numbers"
                  : "Set up your Health profile first to enable this"}
              </span>
            </span>
          </button>

          {error && (
            <p className="rounded-xl bg-terracotta-wash px-3.5 py-2.5 text-sm text-terracotta-deep">{error}</p>
          )}

          {result && (
            <div className="rise rounded-xl border border-olive/40 bg-olive-wash px-4 py-3 text-sm text-olive-deep">
              <p className="font-semibold">
                <IconCheck size={14} className="mr-1 inline" />
                {result.entriesCreated} meals planned
                {result.newRecipes.length > 0 && ` · ${result.newRecipes.length} new recipes added to the book`}
                {result.skippedOccupied > 0 && ` · ${result.skippedOccupied} already-planned slots left untouched`}
              </p>
              {result.newRecipes.length > 0 && (
                <p className="mt-1 text-xs">New: {result.newRecipes.join(" · ")}</p>
              )}
              {result.note && <p className="mt-1 text-xs">{result.note}</p>}
            </div>
          )}

          <div className="flex items-center gap-3">
            <button className="btn-primary flex-1 !py-3" onClick={generate} disabled={busy}>
              <IconSparkle size={16} />
              {busy ? WAIT_LINES[line] : `Plan ${days} days from tomorrow`}
            </button>
            {open && !busy && (
              <button className="btn-icon" onClick={() => setOpen(false)}>
                <IconX size={15} />
              </button>
            )}
          </div>
          <p className="text-[11px] text-ink-faint">
            Never overwrites meals you've already planned. New recipes get USDA nutrition matching
            and land in your book tagged “ai plan”.
          </p>
        </div>
      )}
    </div>
  );
}
