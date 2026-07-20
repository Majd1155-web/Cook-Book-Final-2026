/**
 * Unit-conversion engine — the foundation every gram of nutrition rests on.
 * Run: npm test   (or: npx tsx --test tests/units.test.ts)
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { normalizeUnit, toDisplay, toGrams, unitKind } from "../src/lib/units";

test("normalizeUnit maps aliases to canonical keys", () => {
  assert.equal(normalizeUnit("Tablespoons"), "tbsp");
  assert.equal(normalizeUnit("GRAMS"), "g");
  assert.equal(normalizeUnit("c"), "cup");
  assert.equal(normalizeUnit("lbs"), "lb");
  assert.equal(normalizeUnit("fl oz"), "floz");
  assert.equal(normalizeUnit("cloves"), "clove");
});

test("unitKind classifies mass / volume / count", () => {
  assert.equal(unitKind("kg"), "mass");
  assert.equal(unitKind("tbsp"), "volume");
  assert.equal(unitKind("clove"), "count");
  assert.equal(unitKind("mystery-unit"), "count"); // unknown → count (flag-don't-guess)
});

test("mass converts to grams exactly", () => {
  assert.equal(toGrams(220, "g", null).grams, 220);
  assert.equal(toGrams(1, "kg", null).grams, 1000);
  const oz = toGrams(2, "oz", null);
  assert.ok(Math.abs((oz.grams ?? 0) - 56.699) < 0.01);
  assert.equal(oz.approx, false);
});

test("volume uses exact FDC portion when available", () => {
  const r = toGrams(1, "cup", { portions: [{ unit: "cup", gramsPerUnit: 125 }], density: null });
  assert.equal(r.grams, 125);
  assert.equal(r.approx, false);
});

test("volume falls back to density, then water (flagged approx)", () => {
  const oil = toGrams(100, "ml", { portions: [], density: 0.92 });
  assert.ok(Math.abs((oil.grams ?? 0) - 92) < 0.01);
  assert.equal(oil.approx, false);

  const water = toGrams(250, "ml", null);
  assert.equal(water.grams, 250);
  assert.equal(water.approx, true); // visibly approximate — never silent
});

test("count units NEVER guess without portion data", () => {
  assert.equal(toGrams(2, "piece", null).grams, null);
  const clove = toGrams(3, "clove", { portions: [{ unit: "clove", gramsPerUnit: 5 }], density: null });
  assert.equal(clove.grams, 15);
});

test("toDisplay converts between metric and US sensibly", () => {
  const oz = toDisplay(250, "g", "us");
  assert.equal(oz.unit, "oz");
  assert.ok(Math.abs(oz.value - 8.818) < 0.01);

  const cups = toDisplay(500, "ml", "us");
  assert.equal(cups.unit, "cup");
  assert.ok(Math.abs(cups.value - 2.113) < 0.01);

  const ml = toDisplay(2, "cup", "metric");
  assert.equal(ml.unit, "ml");
  assert.ok(Math.abs(ml.value - 473.18) < 0.1);

  const kg = toDisplay(1500, "g", "metric");
  assert.equal(kg.unit, "kg");
  assert.equal(kg.value, 1.5);

  assert.equal(toDisplay(2, "piece", "us").unit, "piece"); // counts pass through
});
