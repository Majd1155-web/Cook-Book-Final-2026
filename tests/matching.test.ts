/** USDA FDC match-confidence scoring: the gate between "use it" and "flag it". */
import assert from "node:assert/strict";
import { test } from "node:test";
import { LOW_THRESHOLD, MATCH_THRESHOLD, scoreMatch } from "../src/lib/fdc";

test("clear matches clear the confidence bar", () => {
  assert.ok(scoreMatch("olive oil", "Oil, olive, salad or cooking") >= MATCH_THRESHOLD);
  assert.ok(scoreMatch("butter", "Butter, salted") >= MATCH_THRESHOLD);
  assert.ok(
    scoreMatch("chicken breast", "Chicken, broilers or fryers, breast, meat only, raw") >= MATCH_THRESHOLD
  );
});

test("plural/singular differences don't break matching", () => {
  assert.ok(scoreMatch("tomatoes", "Tomatoes, red, ripe, raw") >= MATCH_THRESHOLD);
});

test("unrelated foods fall below the low bar → UNMATCHED, visibly flagged", () => {
  assert.ok(scoreMatch("saffron", "Beef, ground, raw") < LOW_THRESHOLD);
  assert.ok(scoreMatch("maple syrup", "Chicken, broilers or fryers, breast") < LOW_THRESHOLD);
});

test("scores stay within 0..1", () => {
  for (const [a, b] of [["a", "b"], ["olive oil", "Oil, olive"], ["x y z", "x y z"]] as const) {
    const s = scoreMatch(a, b);
    assert.ok(s >= 0 && s <= 1, `${a} vs ${b} → ${s}`);
  }
});
