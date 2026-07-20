/** Weekly report statistics: every number the AI is allowed to cite. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { buildWeekStats } from "../src/lib/report";

const targets = { calories: 2000, proteinG: 120 };

test("averages cover LOGGED days only — empty days don't dilute", () => {
  const s = buildWeekStats({
    days: [
      { dateISO: "2026-07-13", calories: 1900, protein: 110, entries: 3 },
      { dateISO: "2026-07-14", calories: 2100, protein: 130, entries: 2 },
      { dateISO: "2026-07-15", calories: 0, protein: 0, entries: 0 }, // not logged
    ],
    targets,
  });
  assert.equal(s.daysLogged, 2);
  assert.equal(s.avgCalories, 2000);
  assert.equal(s.avgProtein, 120);
  assert.equal(s.calorieVsTargetPct, 100);
  assert.equal(s.proteinVsTargetPct, 100);
});

test("best day is the one closest to the calorie target", () => {
  const s = buildWeekStats({
    days: [
      { dateISO: "2026-07-13", calories: 2600, protein: 100, entries: 1 },
      { dateISO: "2026-07-14", calories: 1980, protein: 100, entries: 1 },
      { dateISO: "2026-07-15", calories: 1500, protein: 100, entries: 1 },
    ],
    targets,
  });
  assert.equal(s.bestDayISO, "2026-07-14");
});

test("nothing logged → nulls, never fake zeros the AI could cite", () => {
  const s = buildWeekStats({ days: [], targets });
  assert.equal(s.daysLogged, 0);
  assert.equal(s.avgCalories, null);
  assert.equal(s.calorieVsTargetPct, null);
  assert.equal(s.bestDayISO, null);
});

test("no targets → percentages null, averages still real", () => {
  const s = buildWeekStats({
    days: [{ dateISO: "2026-07-13", calories: 1800, protein: 90, entries: 2 }],
    targets: null,
  });
  assert.equal(s.avgCalories, 1800);
  assert.equal(s.calorieVsTargetPct, null);
  assert.equal(s.bestDayISO, null);
});

test("weight delta and water average round sensibly", () => {
  const s = buildWeekStats({
    days: [{ dateISO: "2026-07-13", calories: 2000, protein: 120, entries: 1 }],
    targets,
    weightStartKg: 82.4,
    weightEndKg: 81.75,
    waterGlasses: [6, 8, 0, 7], // zero-glass days excluded from the average
    mealsCooked: 4,
  });
  assert.equal(s.weightDeltaKg, -0.7);
  assert.equal(s.avgWaterGlasses, 7);
  assert.equal(s.mealsCooked, 4);
});
