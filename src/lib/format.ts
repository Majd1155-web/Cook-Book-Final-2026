/** Number, fraction, time and date formatting helpers. */

const EIGHTHS: [number, string][] = [
  [0, ""],
  [0.125, "⅛"],
  [0.25, "¼"],
  [0.375, "⅜"],
  [0.5, "½"],
  [0.625, "⅝"],
  [0.75, "¾"],
  [0.875, "⅞"],
  [1, ""],
];

/** 1.5 → "1½", 0.25 → "¼", 3 → "3" (nearest eighth). */
export function toFraction(value: number): string {
  if (value <= 0) return "0";
  const whole = Math.floor(value);
  const rem = value - whole;
  let best = EIGHTHS[0];
  let bestDiff = Infinity;
  for (const f of EIGHTHS) {
    const d = Math.abs(rem - f[0]);
    if (d < bestDiff) {
      bestDiff = d;
      best = f;
    }
  }
  const carried = best[0] === 1 ? whole + 1 : whole;
  const frac = best[0] === 1 ? "" : best[1];
  if (carried === 0 && frac === "") return trimNum(value); // tiny value, show decimal
  if (carried === 0) return frac;
  return `${carried}${frac}`;
}

/** Sensible decimal rounding for metric quantities. */
export function trimNum(value: number): string {
  if (value >= 100) return String(Math.round(value));
  if (value >= 10) return String(Math.round(value * 10) / 10);
  const r = Math.round(value * 100) / 100;
  return String(r);
}

export function formatQty(value: number, fractional: boolean): string {
  return fractional ? toFraction(value) : trimNum(value);
}

export function formatMinutes(min: number): string {
  if (!min) return "—";
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} hr ${m} min` : `${h} hr`;
}

/* ── Dates (meal plan) ────────────────────────────────────────── */

export function toISODate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** Monday of the week containing `d` (UTC-safe for date-only values). */
export function weekStart(d: Date): Date {
  const copy = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const day = copy.getUTCDay(); // 0 = Sun
  const diff = day === 0 ? -6 : 1 - day;
  copy.setUTCDate(copy.getUTCDate() + diff);
  return copy;
}

export function addDays(d: Date, n: number): Date {
  const copy = new Date(d);
  copy.setUTCDate(copy.getUTCDate() + n);
  return copy;
}

export function dayLabel(d: Date): string {
  return d.toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" });
}

export function dateLabel(d: Date): string {
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

export function timeAgo(date: Date): string {
  const s = Math.floor((Date.now() - date.getTime()) / 1000);
  if (s < 60) return "just now";
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const days = Math.floor(h / 24);
  if (days < 30) return `${days}d ago`;
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}
