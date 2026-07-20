/** Food diary logic: AI-estimate sanitization, day totals, rings, water. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { clampGlasses, ringProgress, sanitizeFoodEstimate, sumDiaryDay, WATER_GOAL_GLASSES } from "../src/lib/diary";

test("sanitizeFoodEstimate keeps a sane estimate", () => {
  const e = sanitizeFoodEstimate({
    title: "  2 fried eggs with toast  ",
    calories: 385.234,
    protein: 18.77,
    carbs: 22,
    fat: 24,
    fiber: 1.5,
    confidence: 0.8,
  });
  assert.ok(e);
  assert.equal(e!.title, "2 fried eggs with toast");
  assert.equal(e!.calories, 385.2);
  assert.equal(e!.protein, 18.8);
  assert.equal(e!.confidence, 0.8);
});

test("sanitizeFoodEstimate rejects junk (no title / no calories / negative)", () => {
  assert.equal(sanitizeFoodEstimate(null), null);
  assert.equal(sanitizeFoodEstimate({ title: "", calories: 100 }), null);
  assert.equal(sanitizeFoodEstimate({ title: "air", calories: 0 }), null);
  const neg = sanitizeFoodEstimate({ title: "weird", calories: 300, protein: -50 });
  assert.equal(neg!.protein, 0); // negatives floor to 0, never propagate
});

test("sanitizeFoodEstimate clamps absurd values and confidence", () => {
  const e = sanitizeFoodEstimate({ title: "feast", calories: 99999, protein: 9999, confidence: 7 });
  assert.equal(e!.calories, 5000);
  assert.equal(e!.protein, 500);
  assert.equal(e!.confidence, 1);
});

test("sumDiaryDay totals and rounds to one decimal", () => {
  const t = sumDiaryDay([
    { calories: 380.25, protein: 18.1, carbs: 20, fat: 22, fiber: 1 },
    { calories: 620.5, protein: 42.15, carbs: 55, fat: 18, fiber: 6 },
  ]);
  assert.equal(t.calories, 1000.8); // 380.25 + 620.5 rounded to 1 dp
  assert.equal(t.protein, 60.3);
  assert.equal(t.entries, 2);
});

test("ringProgress fills toward the target and caps at 110%", () => {
  assert.equal(ringProgress(1000, 2000), 0.5);
  assert.equal(ringProgress(2600, 2000), 1.1); // overshoot capped, stays readable
  assert.equal(ringProgress(500, null), 0); // no target → empty ring, not NaN
  assert.equal(ringProgress(500, 0), 0);
});

test("water glasses clamp to 0–20 whole glasses", () => {
  assert.equal(clampGlasses(-3), 0);
  assert.equal(clampGlasses(4.6), 5);
  assert.equal(clampGlasses(99), 20);
  assert.equal(clampGlasses(NaN), 0);
  assert.ok(WATER_GOAL_GLASSES >= 6 && WATER_GOAL_GLASSES <= 10);
});
