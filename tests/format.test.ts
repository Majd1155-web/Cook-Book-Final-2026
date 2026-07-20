/** Formatting + date helpers used across every page. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { addDays, formatMinutes, toFraction, toISODate, trimNum, weekStart } from "../src/lib/format";

test("toFraction renders kitchen-friendly eighths", () => {
  assert.equal(toFraction(1.5), "1½");
  assert.equal(toFraction(0.25), "¼");
  assert.equal(toFraction(0.125), "⅛");
  assert.equal(toFraction(3), "3");
  assert.equal(toFraction(2.75), "2¾");
});

test("trimNum rounds by magnitude", () => {
  assert.equal(trimNum(236.588), "237"); // ≥100 → integer
  assert.equal(trimNum(23.66), "23.7"); // ≥10 → one decimal
  assert.equal(trimNum(9.876), "9.88"); // <10 → two decimals
});

test("formatMinutes reads like a cookbook", () => {
  assert.equal(formatMinutes(0), "—");
  assert.equal(formatMinutes(45), "45 min");
  assert.equal(formatMinutes(60), "1 hr");
  assert.equal(formatMinutes(80), "1 hr 20 min");
});

test("weekStart always lands on Monday (UTC-safe)", () => {
  assert.equal(toISODate(weekStart(new Date("2026-07-19T12:00:00Z"))), "2026-07-13");
  assert.equal(toISODate(weekStart(new Date("2026-07-13T00:00:00Z"))), "2026-07-13");
  assert.equal(toISODate(weekStart(new Date("2026-07-15T23:00:00Z"))), "2026-07-13");
});

test("addDays is timezone-stable across month boundaries", () => {
  assert.equal(toISODate(addDays(new Date("2026-01-31T00:00:00Z"), 1)), "2026-02-01");
});
