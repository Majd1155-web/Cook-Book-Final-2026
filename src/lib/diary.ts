/** Pure food-diary logic — fully unit-tested (tests/diary.test.ts). */

export interface FoodEstimate {
  title: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
  /** model's own 0–1 confidence; low values are surfaced to the user */
  confidence: number;
}

/** Defensive cleanup of an AI food estimate — junk never reaches the diary. */
export function sanitizeFoodEstimate(raw: any): FoodEstimate | null {
  if (!raw || typeof raw.title !== "string" || !raw.title.trim()) return null;
  const num = (v: any, max: number) => {
    const n = Number(v);
    return Number.isFinite(n) && n >= 0 ? Math.min(max, Math.round(n * 10) / 10) : 0;
  };
  const calories = num(raw.calories, 5000);
  if (calories <= 0) return null; // an estimate without calories is useless
  return {
    title: raw.title.trim().slice(0, 120),
    calories,
    protein: num(raw.protein, 500),
    carbs: num(raw.carbs, 1000),
    fat: num(raw.fat, 500),
    fiber: num(raw.fiber, 200),
    confidence: Math.max(0, Math.min(1, Number(raw.confidence) || 0.5)),
  };
}

export interface DiaryTotals {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
  entries: number;
}

export function sumDiaryDay(
  entries: { calories: number; protein: number; carbs: number; fat: number; fiber: number }[]
): DiaryTotals {
  const t: DiaryTotals = { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0, entries: entries.length };
  for (const e of entries) {
    t.calories += e.calories;
    t.protein += e.protein;
    t.carbs += e.carbs;
    t.fat += e.fat;
    t.fiber += e.fiber;
  }
  for (const k of ["calories", "protein", "carbs", "fat", "fiber"] as const) {
    t[k] = Math.round(t[k] * 10) / 10;
  }
  return t;
}

/** Ring fill fraction, capped at 110% so overshoot stays readable. */
export function ringProgress(value: number, target: number | null | undefined): number {
  if (!target || target <= 0) return 0;
  return Math.max(0, Math.min(1.1, value / target));
}

export const WATER_GOAL_GLASSES = 8; // ≈2 L in 250 ml glasses

export function clampGlasses(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(20, Math.round(n)));
}
