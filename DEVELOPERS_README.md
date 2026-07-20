# Developer's Handbook — Salt & Ember

The map you need to work on this app alone. Setup/deploy lives in `README.md`; testing in
`tests/UNIT_TEST_README.md`. This file answers: *where does each feature live, and how do the
pieces fit?*

## Architecture in one paragraph

Next.js 14 App Router, everything server-rendered by default. **Pages** (`src/app/**/page.tsx`)
are server components: they authenticate via `requireUser()`, fetch through `src/lib/queries.ts`,
and hand plain serializable props to **client components** (`src/components/*.tsx`) for
interactivity. All writes go through **server actions** (`src/lib/actions.ts`) or a few **route
handlers** (`src/app/api/**`). Data lives in Neon Postgres via Prisma (`prisma/schema.prisma`);
`src/lib/db.ts` holds the client singleton. Styling is Tailwind with the design system in
`src/app/globals.css` (tokens in `tailwind.config.ts`): Fraunces display serif + Work Sans,
terracotta/cream/olive.

## The two invariants — never break these

1. **Tenant isolation.** A Household is the tenant. Every query in `queries.ts` takes
   `householdId` as its *first argument*; every action derives it from the *session JWT*
   (`requireUser()`), never from client input. Cross-tenant writes are prevented with
   `updateMany/deleteMany({ where: { id, householdId } })` or `assertRecipeInHousehold`.
   The only global tables are the nutrition dictionary (`Ingredient`, `NutritionCache`) — no
   user content. `HealthProfile`, `CoachMessage`, `BodyMetric` are scoped per *user*, not household.
2. **Nutrition honesty.** Numbers come from USDA FoodData Central or explicit manual entry —
   never invented. Anything uncertain is *flagged* (`MatchStatus`, warnings from
   `computeRecipeNutrition`) and surfaced in the UI (`FixMatch.tsx`).

## Feature map

**Auth & accounts** — Config in `src/lib/auth.ts` (NextAuth v4 credentials, JWT sessions,
`SESSION_MAX_AGE_HOURS` default 10h, JWT carries `householdId`/`role`, self-healing hydration
for stale tokens, `requireUser()` helper). Route: `src/app/api/auth/[...nextauth]/route.ts`.
Gatekeeping: `src/middleware.ts` (everything protected except login/signup/PWA assets).
Screens: `src/app/login/page.tsx`, `src/app/signup/page.tsx` (server-driven redirect via
`signIn(..., { callbackUrl })` — don't switch back to client-side `router.push`, it races).
Signup API: `src/app/api/signup/route.ts` (create household as OWNER, or join by invite code).
Two starter accounts: `prisma/seed.ts`.

**Households** — Models `Household`/`User`/`Role`. Settings page `src/app/household/page.tsx`
+ `src/components/HouseholdSettings.tsx` (rename, copy/rotate invite code — owner-only actions
`renameHousehold`/`regenerateInviteCode` in `actions.ts`). Codes: `src/lib/invite.ts`.

**Recipes** — Models `Recipe`/`RecipeStep`/`Tag`/`RecipeTag`/`RecipeIngredient`. Browse:
`src/app/recipes/page.tsx` + `Filters.tsx` (URL-param search) + `RecipeCard.tsx`. Detail
(magazine spread): `src/app/recipes/[id]/page.tsx` composing `RecipeKitchen.tsx` (servings
scaling, metric⇄US toggle, checklist, nutrition panel — scaling is client-side; per-serving
values are scale-invariant), `StepList.tsx`, `FixMatch.tsx`, `CookJournal.tsx`, `Comments.tsx`.
Editor (create+edit): `RecipeForm.tsx` — one big client component; saving calls `saveRecipe`
which upserts ingredients into the global dictionary, rebuilds steps/tags/lines, then runs
USDA matching for new ingredients. Empty-able number inputs use the `number | ""` state
pattern — copy it for any new numeric field or you'll resurrect the sticky-zero bug.

**Nutrition engine** (the crown jewels, all pure logic):
- `src/lib/units.ts` — canonical units, aliases, `toGrams` (mass exact; volume via FDC portion
  → density → water-flagged; count only via portion data), `toDisplay` metric⇄US.
- `src/lib/fdc.ts` — USDA client (`searchFoods`, `getFoodFull`), portion parsing to
  `{unit, gramsPerUnit}` + density, Neon caching (`ensureCached` → `NutritionCache`),
  match scoring (`scoreMatch`, thresholds) and `resolveIngredient` state machine
  (`PENDING → MATCHED | LOW_CONFIDENCE | UNMATCHED`; `MANUAL` set by users).
- `src/lib/nutrition.ts` — `computeRecipeNutrition(lines, servings)` → totals, per-serving,
  warnings, coverage. Fix-match UI posts to `/api/fdc/search` and actions
  `fixMatch`/`setManualNutrition`/`retryMatch`.

**AI layer** — `src/lib/ai.ts` is the only file that talks to models: Gemini with a
**model-name fallback chain** (retired names 404 → next candidate → winner cached;
`GEMINI_MODEL` env overrides) plus an OpenAI-compatible fallback; `aiJson` (strict JSON),
`aiText` (chat), `sanitizeDraft` (defensive cleanup of model output → `AiRecipeDraft`).
Consumers:
- *Ideas wizard* `src/app/ideas/page.tsx` + `IdeasWizard.tsx` → `/api/ai/suggest` — invents 3
  recipes; "Add to book" stashes the draft via `src/lib/draft.ts` (sessionStorage) and the
  editor picks it up on mount.
- *Import from anywhere* — `/api/ai/import` (websites via text+JSON-LD; Instagram/TikTok/
  YouTube via og:caption + cover image vision) and `/api/ai/photo-import` (screenshots),
  both wired into `RecipeForm`'s import section.
- *Fridge Snap* — `FridgeSnap.tsx` → `/api/ai/vision` → `addManyPantry`.
- *Nutrition coach* — `CoachChat.tsx` → `/api/ai/coach`; grounded in profile, targets, planned
  week, cook history, and progress stats; history in `CoachMessage`.
- *AI meal planner* — `AiPlanner.tsx` (on Plan) → `/api/ai/mealplan`: fills 5–21 days
  preferring book recipes, invents ≤6 new ones (tagged "ai plan"), never overwrites existing
  entries, matches new ingredients against USDA within a time budget.

**Pantry & suggestions** — `PantryItem` model (household-scoped on-hand state; ingredient
names stay global). Page `src/app/pantry/page.tsx` + `PantryManager.tsx`. "What can I make"
ranking: `getPantryMatches` in `queries.ts`. Related recipes: `getRelatedRecipes` (shared
tags ×2, cuisine ×2, shared ingredients ×1).

**Meal plan & shopping** — Models `MealPlanEntry` (date+slot+servings), `ShoppingListItem`.
Pages `src/app/plan/page.tsx` (+ `PlanControls.tsx`: add/remove entries, send-week-to-list)
and `src/app/shopping/page.tsx` (+ `ShoppingList.tsx`, optimistic check-off). Consolidation
math (`consolidateWeek` in `queries.ts`) sums mass in grams / volume in ml / counts per unit,
scaled to planned servings. Cross-device "sync" is `AutoRefresh.tsx` (refetch on focus +
interval) — deliberate simplicity over websockets.

**Cook Mode & Kitchen Diary** — `src/app/recipes/[id]/cook/page.tsx` + `CookMode.tsx`
(wake lock, swipe steps, regex-detected "20 min" → tap timers with WebAudio alarm, ingredient
drawer). Finishing deep-links to `?cooked=1`, which auto-opens `CookJournal.tsx` (model
`CookLog`: rating/note/photo).

**Health hub** — `src/app/health/page.tsx`. Profile (`HealthProfile` model,
`HealthProfileForm.tsx`) → targets from `src/lib/health.ts` (Mifflin–St Jeor, ISSN, IOM,
DGA, WHO — sources rendered in-app; keep citations true if you change constants). Weekly
dashboard: `getWeekNutrition` (assumes 1 serving/planned meal). Progress: `BodyMetric` model,
`WeightTracker.tsx` (SVG sparkline + 7-entry moving average; latest weigh-in auto-updates the
profile so targets track the body), streak/adherence from `getProgressStats`.

**Guided tour** — steps + copy in `src/lib/tourSteps.ts` (bump `TOUR_VERSION` when you add
steps so users are re-offered), engine in `Tour.tsx` (spotlight via box-shadow cutout,
cross-page navigation with target polling, graceful skip when a target is absent), anchors
are `data-tour="..."` attributes. Adding a feature? Add an anchor + a step, run the coverage
check idea from the test guide. `TourLauncher.tsx` replays it.

**PWA & photos** — `public/manifest.json` + icons, metas in `src/app/layout.tsx`. Uploads:
`/api/upload` → Vercel Blob (recipe hero, diary photos).

## Data model quick reference

`Household` ← `User` (role, per-user: `HealthProfile`, `BodyMetric`, `CoachMessage`) ·
`Recipe` (→ `RecipeStep`, `RecipeIngredient` → global `Ingredient` → `NutritionCache`,
`RecipeTag` → `Tag`, `Comment`, `CookLog`, `MealPlanEntry`) · `PantryItem` ·
`ShoppingListItem`. All household-owned rows carry `householdId` with an index.

## Gotchas that will bite you exactly once

- **Schema changed?** `npx prisma generate` + `npm run db:migrate`, always as a pair. The
  `predev`/`prebuild` hooks regenerate automatically; the migrate half is on you (a new
  migration folder in `prisma/migrations` is the tell).
- **Server actions that redirect** (`saveRecipe`, `deleteRecipe`) throw `NEXT_REDIRECT`
  internally — don't wrap them in try/catch on the client.
- **`prisma migrate diff`** wrote our migrations; data-preserving ones (households) were
  hand-edited to backfill before adding NOT NULL — follow that pattern for breaking changes.
- Route handlers may only export HTTP verbs — shared helpers go in `src/lib/`.
- Keep inputs ≥16px on mobile (`.input` handles it) or iOS zooms on focus.
- AI JSON responses are never trusted raw: always through `sanitizeDraft`/zod.

## Roadmap notes (from planning discussions)

Native device health tracking (steps/heart rate) requires wrapping this app in Capacitor and
bridging HealthKit (iOS) / Health Connect (Android) — phones can't expose these to web apps.
Paid tier: the coach + planner are the natural membership boundary (isolated behind
`/api/ai/*`). Postgres RLS: viable once off the pooled connection; isolation currently lives
in the data layer by design.
