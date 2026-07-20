/** Pure weekly-report statistics — fully unit-tested (tests/report.test.ts). */
import type { Targets } from "./health";

export interface DayTotals {
  dateISO: string;
  calories: number;
  protein: number;
  entries: number;
}

export interface WeekStats {
  daysLogged: number;
  avgCalories: number | null; // over logged days only
  avgProtein: number | null;
  calorieVsTargetPct: number | null; // 100 = on target
  proteinVsTargetPct: number | null;
  bestDayISO: string | null; // closest to calorie target among logged days
  weightDeltaKg: number | null;
  avgWaterGlasses: number | null;
  mealsCooked: number;
}

export function buildWeekStats(input: {
  days: DayTotals[];
  targets: Pick<Targets, "calories" | "proteinG"> | null;
  weightStartKg?: number | null;
  weightEndKg?: number | null;
  waterGlasses?: number[]; // per logged day
  mealsCooked?: number;
}): WeekStats {
  const logged = input.days.filter((d) => d.entries > 0);
  const n = logged.length;

  const avg = (f: (d: DayTotals) => number) =>
    n === 0 ? null : Math.round(logged.reduce((s, d) => s + f(d), 0) / n);

  const avgCalories = avg((d) => d.calories);
  const avgProtein = avg((d) => d.protein);

  const pct = (value: number | null, target: number | undefined) =>
    value == null || !target || target <= 0 ? null : Math.round((value / target) * 100);

  let bestDayISO: string | null = null;
  if (n > 0 && input.targets?.calories) {
    bestDayISO = logged.reduce((best, d) =>
      Math.abs(d.calories - input.targets!.calories) < Math.abs(best.calories - input.targets!.calories)
        ? d
        : best
    ).dateISO;
  }

  const weightDeltaKg =
    input.weightStartKg != null && input.weightEndKg != null
      ? Math.round((input.weightEndKg - input.weightStartKg) * 10) / 10
      : null;

  const water = (input.waterGlasses ?? []).filter((g) => g > 0);

  return {
    daysLogged: n,
    avgCalories,
    avgProtein,
    calorieVsTargetPct: pct(avgCalories, input.targets?.calories),
    proteinVsTargetPct: pct(avgProtein, input.targets?.proteinG),
    bestDayISO,
    weightDeltaKg,
    avgWaterGlasses: water.length ? Math.round((water.reduce((s, g) => s + g, 0) / water.length) * 10) / 10 : null,
    mealsCooked: input.mealsCooked ?? 0,
  };
}
