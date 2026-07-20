/**
 * Health targets: the published-science math (Mifflin–St Jeor, ISSN, IOM,
 * WHO) that every dashboard number and coach answer builds on.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { computeTargets } from "../src/lib/health";

const base = {
  sex: "MALE" as const,
  birthYear: new Date().getFullYear() - 36,
  heightCm: 180,
  weightKg: 80,
  activity: "MODERATE" as const,
  goal: "MAINTAIN" as const,
};

test("Mifflin–St Jeor BMR for a known case", () => {
  // 10×80 + 6.25×180 − 5×36 + 5 = 1750
  assert.equal(computeTargets(base).bmr, 1750);
});

test("TDEE applies the activity multiplier (moderate = 1.55)", () => {
  assert.equal(computeTargets(base).tdee, Math.round(1750 * 1.55));
});

test("goals shift calories: −500 to lose, +350 to gain", () => {
  const maintain = computeTargets(base).calories;
  assert.equal(computeTargets({ ...base, goal: "LOSE" }).calories, maintain - 500);
  assert.equal(computeTargets({ ...base, goal: "GAIN" }).calories, maintain + 350);
});

test("protein follows ISSN ranges per goal (g/kg bodyweight)", () => {
  assert.equal(computeTargets(base).proteinG, Math.round(1.4 * 80));
  assert.equal(computeTargets({ ...base, goal: "LOSE" }).proteinG, Math.round(1.8 * 80));
});

test("female BMR uses the −161 constant", () => {
  const f = computeTargets({ ...base, sex: "FEMALE" });
  assert.equal(f.bmr, 1750 - 166); // (+5 male) vs (−161 female) → 166 apart
});

test("calorie floor: never below 1200 kcal", () => {
  const tiny = computeTargets({
    sex: "FEMALE",
    birthYear: new Date().getFullYear() - 70,
    heightCm: 150,
    weightKg: 45,
    activity: "SEDENTARY",
    goal: "LOSE",
  });
  assert.ok(tiny.calories >= 1200);
});

test("fiber follows IOM: 14 g per 1000 kcal", () => {
  const t = computeTargets(base);
  assert.equal(t.fiberG, Math.round((t.calories / 1000) * 14));
});

test("macros are internally consistent (kcal from P/F/C ≈ target)", () => {
  const t = computeTargets(base);
  const kcal = t.proteinG * 4 + t.fatG * 9 + t.carbsG * 4;
  assert.ok(Math.abs(kcal - t.calories) < 20, `${kcal} vs ${t.calories}`);
});
