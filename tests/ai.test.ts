/**
 * AI layer safety: draft sanitization (nothing malformed reaches the editor)
 * and the Gemini model fallback chain (retired models never break the app).
 */
import assert from "node:assert/strict";
import { test } from "node:test";

process.env.GEMINI_API_KEY = "test-key";
delete process.env.GEMINI_MODEL;

test("sanitizeDraft cleans a valid draft and normalizes junk units", async () => {
  const { sanitizeDraft } = await import("../src/lib/ai");
  const d = sanitizeDraft({
    title: "Test dish",
    description: "d",
    cuisine: "c",
    servings: 99, // clamped to 16
    prepMin: 10,
    cookMin: 20,
    tags: ["Dinner", "QUICK"],
    ingredients: [
      { quantity: 200, unit: "Grams", name: "Chicken Thigh", note: "" }, // unknown unit → g
      { quantity: -5, unit: "g", name: "bad quantity" }, // dropped
    ],
    steps: ["Cook it."],
  });
  assert.ok(d);
  assert.equal(d!.servings, 16);
  assert.equal(d!.ingredients.length, 1);
  assert.equal(d!.ingredients[0].unit, "g");
  assert.equal(d!.ingredients[0].name, "chicken thigh");
  assert.deepEqual(d!.tags, ["dinner", "quick"]);
});

test("sanitizeDraft rejects drafts missing essentials", async () => {
  const { sanitizeDraft } = await import("../src/lib/ai");
  assert.equal(sanitizeDraft(null), null);
  assert.equal(sanitizeDraft({ title: "No ingredients", ingredients: [], steps: ["x"] }), null);
  assert.equal(
    sanitizeDraft({ title: "No steps", ingredients: [{ quantity: 1, unit: "g", name: "x" }], steps: [] }),
    null
  );
});

test("Gemini fallback chain skips retired models and caches the winner", async () => {
  const calls: string[] = [];
  const realFetch = globalThis.fetch;
  (globalThis as any).fetch = async (url: string) => {
    const model = String(url).match(/models\/([^:]+):/)?.[1] ?? "?";
    calls.push(model);
    if (calls.length <= 2) {
      return {
        ok: false,
        status: 404,
        text: async () =>
          JSON.stringify({ error: { message: `This model models/${model} is no longer available.` } }),
      };
    }
    return {
      ok: true,
      json: async () => ({ candidates: [{ content: { parts: [{ text: '{"ok":true}' }] } }] }),
    };
  };
  try {
    const { aiJson } = await import("../src/lib/ai");
    const r1 = await aiJson<{ ok: boolean }>({ system: "s", user: "u" });
    assert.equal(r1.ok, true);
    assert.equal(calls.length, 3); // two 404s skipped, third answered
    const before = calls.length;
    await aiJson<{ ok: boolean }>({ system: "s", user: "u" });
    assert.equal(calls.length - before, 1); // cached working model → single request
  } finally {
    globalThis.fetch = realFetch;
  }
});
