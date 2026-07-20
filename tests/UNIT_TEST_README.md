# Unit Test Guide

Every test runs on Node's built-in test runner via `tsx` — no extra frameworks, no config.

```
npm test                                # run everything
npx tsx --test tests/units.test.ts      # run one file
npx tsx --test --test-name-pattern="fallback" tests/ai.test.ts   # run one test
```

Tests cover the **pure logic layer** (`src/lib`), which is where every number the app shows
is computed. UI components and API routes are exercised separately (see "What's not here").

## The files, and what breaks if they fail

**`units.test.ts` — unit conversion engine** (`src/lib/units.ts`)
The foundation of all nutrition math. Covers: alias normalization ("Tablespoons" → `tbsp`),
mass→gram exactness, volume conversion through FDC portion data → density → water fallback
(and that the fallback is *flagged* approx), the golden rule that count units ("2 pieces")
return `null` rather than a guess when no portion data exists, and metric ⇄ US display
conversion. If these fail, every nutrition panel in the app is wrong.

**`format.test.ts` — display formatting** (`src/lib/format.ts`)
Kitchen fractions (1.5 → "1½"), magnitude-aware rounding, "1 hr 20 min" time rendering, and
the UTC-safe Monday-of-week math the meal planner depends on. A timezone bug here shifts
meal plans by a day for users west of Greenwich — that's why `weekStart` gets three cases.

**`nutrition.test.ts` — recipe nutrition math** (`src/lib/nutrition.ts`)
Totals and per-serving division, plus the app's honesty guarantees: unmatched ingredients are
*excluded and flagged* (never silently guessed), manual per-100 g overrides win, count units
without portion data warn instead of pretending, water-density fallbacks carry a visible
warning, and `coverage` reports exactly how much of a recipe the totals represent.

**`matching.test.ts` — USDA match confidence** (`src/lib/fdc.ts` → `scoreMatch`)
The gate deciding whether an FDC hit is trusted, flagged low-confidence, or rejected.
Covers clear matches clearing `MATCH_THRESHOLD`, plural/singular tolerance, unrelated foods
falling below `LOW_THRESHOLD`, and score bounds. Loosening this gate quietly poisons
nutrition data — run these after any scoring tweak.

**`ai.test.ts` — AI safety layer** (`src/lib/ai.ts`)
Two things: `sanitizeDraft` (nothing malformed from a model ever reaches the recipe editor —
junk units become grams, negative quantities are dropped, missing essentials reject the whole
draft) and the **Gemini model fallback chain** with a mocked `fetch` — retired model names
(404) are skipped and the first working model is cached so later calls cost one request.
This is the test that would have caught the July 2026 `gemini-2.5-flash` retirement.

**`health.test.ts` — published-science targets** (`src/lib/health.ts`)
Mifflin–St Jeor BMR against a hand-computed case, activity multipliers, goal deltas
(−500/+350), ISSN protein per goal, the female constant, the 1200 kcal floor, IOM fiber,
and an internal-consistency check that protein+fat+carb calories re-sum to the target.
These numbers are quoted to users with citations — they must never drift silently.

**`invite.test.ts` — invite codes** (`src/lib/invite.ts`)
Length, the unambiguous alphabet (no 0/O/1/I/L), and collision sanity.

## Adding a test

Create `tests/<area>.test.ts`, import from `node:test` + `node:assert/strict`, import the
target from `../src/lib/...`, and add the file to the `test` script in `package.json`
(explicit list — Windows `cmd` doesn't expand globs). Convention: one behavior per `test()`,
named as a sentence about the guarantee, with a comment showing any hand-computed expectation.

## What's not here (and how those layers are verified)

React components and API routes aren't unit-tested — they're covered by the production
build's full type-check plus live end-to-end runs (auth flow, page rendering, API guards)
against an in-process Postgres (PGlite) during development. `scripts/verify-core.ts`
additionally exercises the unit engine against the **live USDA API** — run it when you
suspect FDC changed shape: `npx tsx scripts/verify-core.ts`.

## CI hint

`npm test` exits non-zero on failure, so a minimal GitHub Action is:
`npm ci && npx prisma generate && npm test && npm run build`.
