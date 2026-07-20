/**
 * Recipe nutrition math: totals, per-serving division, and — critically —
 * the honesty guarantees (flag, never guess).
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { computeRecipeNutrition } from "../src/lib/nutrition";

/** Minimal fake of a RecipeIngredient row with its Ingredient + cache. */
function line(opts: {
  qty: number;
  unit: string;
  status?: string;
  per100?: Partial<Record<string, number>>;
  manual?: Partial<Record<string, number>>;
  portions?: { unit: string; gramsPerUnit: number }[];
}) {
  return {
    id: Math.random().toString(36),
    quantity: opts.qty,
    unit: opts.unit,
    ingredient: {
      id: Math.random().toString(36),
      name: "test ingredient",
      matchStatus: opts.status ?? (opts.manual ? "MANUAL" : "MATCHED"),
      manualNutrition: opts.manual ?? null,
      nutrition: opts.per100
        ? { nutrients: opts.per100, portions: opts.portions ?? [], density: null, description: "Test food" }
        : null,
    },
  } as any;
}

test("200 g of a 100 kcal/100 g food = 200 kcal; per-serving divides by servings", () => {
  const r = computeRecipeNutrition([line({ qty: 200, unit: "g", per100: { calories: 100, protein: 10 } })], 2);
  assert.equal(r.total.calories, 200);
  assert.equal(r.perServing.calories, 100);
  assert.equal(r.perServing.protein, 10);
  assert.equal(r.coverage, 1);
  assert.equal(r.warnings.length, 0);
});

test("unmatched ingredients are EXCLUDED and loudly flagged — never guessed", () => {
  const r = computeRecipeNutrition(
    [
      line({ qty: 100, unit: "g", per100: { calories: 100 } }),
      line({ qty: 100, unit: "g", status: "UNMATCHED" }),
    ],
    1
  );
  assert.equal(r.total.calories, 100); // only the matched line counts
  assert.equal(r.coverage, 0.5);
  assert.ok(r.warnings.some((w) => w.kind === "unmatched"));
});

test("manual per-100g values override everything", () => {
  const r = computeRecipeNutrition([line({ qty: 50, unit: "g", manual: { calories: 400 } })], 1);
  assert.equal(r.total.calories, 200); // 50 g × 400/100g
});

test("count units without portion data produce a no-conversion warning", () => {
  const r = computeRecipeNutrition([line({ qty: 2, unit: "piece", per100: { calories: 155 } })], 1);
  assert.equal(r.includedLines, 0);
  assert.ok(r.warnings.some((w) => w.kind === "no-conversion"));
});

test("count units WITH portion data compute correctly (2 eggs × 50 g)", () => {
  const r = computeRecipeNutrition(
    [line({ qty: 2, unit: "piece", per100: { calories: 155 }, portions: [{ unit: "piece", gramsPerUnit: 50 }] })],
    1
  );
  assert.equal(r.total.calories, 155); // 100 g of egg
});

test("water-density fallback is included but flagged approx-volume", () => {
  const r = computeRecipeNutrition([line({ qty: 100, unit: "ml", per100: { calories: 50 } })], 1);
  assert.equal(r.total.calories, 50);
  assert.ok(r.warnings.some((w) => w.kind === "approx-volume"));
});
