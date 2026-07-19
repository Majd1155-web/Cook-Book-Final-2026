"use client";

/**
 * Weight log + trend: the retention feature every big health app builds.
 * Log a weigh-in, see the 90-day trend with a smoothed line, and your
 * calorie/protein targets recalculate automatically from the latest entry.
 */
import { useMemo, useState, useTransition } from "react";
import { deleteWeight, logWeight } from "@/lib/actions";
import { IconCheck, IconTrash } from "./Icons";

export interface WeightEntry {
  id: string;
  dateISO: string;
  weightKg: number;
}

export default function WeightTracker({
  entries,
  delta30d,
}: {
  entries: WeightEntry[];
  delta30d: number | null;
}) {
  const todayISO = new Date().toISOString().slice(0, 10);
  const [weight, setWeight] = useState<number | "">("");
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const latest = entries[entries.length - 1];

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (weight === "") return;
    setError(null);
    startTransition(async () => {
      const res = await logWeight(todayISO, Number(weight));
      if (res?.error) setError(res.error);
      else {
        setWeight("");
        setSaved(true);
        setTimeout(() => setSaved(false), 2500);
      }
    });
  }

  return (
    <div className="card space-y-4 p-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Weight trend</p>
          {latest ? (
            <p className="mt-1 flex items-baseline gap-2">
              <span className="font-display text-4xl font-semibold tracking-tight">
                {latest.weightKg.toFixed(1)}
              </span>
              <span className="text-sm text-ink-soft">kg</span>
              {delta30d != null && (
                <span
                  className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                    delta30d <= 0 ? "bg-olive-wash text-olive-deep" : "bg-terracotta-wash text-terracotta-deep"
                  }`}
                >
                  {delta30d > 0 ? "+" : ""}
                  {delta30d} kg / 30 days
                </span>
              )}
            </p>
          ) : (
            <p className="mt-1 text-sm text-ink-soft">
              Log your first weigh-in — trends appear after a few entries.
            </p>
          )}
        </div>

        <form className="flex items-center gap-2" onSubmit={submit}>
          <input
            type="number"
            min={30}
            max={300}
            step="0.1"
            placeholder="kg today"
            className="input !w-28 text-right tabular-nums"
            value={weight}
            onChange={(e) => setWeight(e.target.value === "" ? "" : Number(e.target.value))}
          />
          <button className="btn-primary !px-4 !py-2.5" disabled={pending || weight === ""}>
            {saved ? <IconCheck size={16} /> : "Log"}
          </button>
        </form>
      </div>
      {error && <p className="text-sm text-terracotta-deep">{error}</p>}

      {entries.length >= 2 && <Sparkline entries={entries} />}

      {entries.length > 0 && (
        <ul className="flex flex-wrap gap-2 border-t border-line-soft pt-3">
          {entries.slice(-5).reverse().map((m) => (
            <li key={m.id} className="group flex items-center gap-1.5 rounded-full bg-paper px-3 py-1 text-xs tabular-nums text-ink-soft">
              {m.dateISO.slice(5)} · <strong>{m.weightKg.toFixed(1)}</strong> kg
              <button
                className="hidden text-ink-faint hover:text-terracotta group-hover:inline"
                title="Delete entry"
                onClick={() => startTransition(() => deleteWeight(m.id))}
              >
                <IconTrash size={11} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="text-[11px] text-ink-faint">
        Your latest weigh-in automatically updates the profile, so calorie and protein targets stay
        honest as your body changes.
      </p>
    </div>
  );
}

function Sparkline({ entries }: { entries: WeightEntry[] }) {
  const W = 560;
  const H = 96;
  const PADX = 6;
  const PADY = 12;

  const { path, avgPath, min, max } = useMemo(() => {
    const ws = entries.map((e) => e.weightKg);
    const lo = Math.min(...ws);
    const hi = Math.max(...ws);
    const span = Math.max(0.8, hi - lo);
    const x = (i: number) =>
      PADX + (entries.length === 1 ? 0 : (i / (entries.length - 1)) * (W - PADX * 2));
    const y = (w: number) => PADY + (1 - (w - lo) / span) * (H - PADY * 2);

    const pts = entries.map((e, i) => `${x(i).toFixed(1)},${y(e.weightKg).toFixed(1)}`);

    // 7-entry moving average for the smooth trend line
    const avg = entries.map((_, i) => {
      const win = entries.slice(Math.max(0, i - 6), i + 1);
      return win.reduce((s, e) => s + e.weightKg, 0) / win.length;
    });
    const avgPts = avg.map((w, i) => `${x(i).toFixed(1)},${y(w).toFixed(1)}`);

    return { path: pts.join(" "), avgPath: avgPts.join(" "), min: lo, max: hi };
  }, [entries]);

  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-24 w-full" preserveAspectRatio="none" aria-label="Weight trend chart">
        <polyline points={path} fill="none" stroke="#E8CDBE" strokeWidth="2" strokeLinejoin="round" />
        <polyline points={avgPath} fill="none" stroke="#BC4B26" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <div className="flex justify-between text-[10px] tabular-nums text-ink-faint">
        <span>{entries[0].dateISO}</span>
        <span>
          {min.toFixed(1)}–{max.toFixed(1)} kg
        </span>
        <span>{entries[entries.length - 1].dateISO}</span>
      </div>
    </div>
  );
}
