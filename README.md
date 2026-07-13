# Salt & Ember

A cookbook for two — recipes, real USDA nutrition, AI meal ideas, meal planning, and a shared shopping list. Built with Next.js (App Router) + TypeScript, Prisma, Neon Postgres, NextAuth, Vercel Blob, and Tailwind. Installable on your phone as a free PWA.

The name and tagline live in `src/lib/config.ts` — change them to whatever feels like yours.

## What's inside

Recipe editor with metric-first quantities, live servings scaling, and a metric ⇄ US unit toggle. Nutrition (calories, macros, fiber, sodium, sugar, and key micronutrients) is pulled from the **USDA FoodData Central API** — never guessed — cached in Neon, and computed per serving and per recipe with proper gram conversion (FDC portion data handles "1 cup" and "1 clove" correctly). Anything that can't be matched confidently is flagged visibly with a built-in fix panel (re-search USDA or enter label values manually). Plus: tags, favorites, search/filter by ingredient/tag/cuisine/time, a pantry-based "what can I make", related-recipe suggestions, a weekly meal plan, and a consolidated shopping list shared between both accounts.

### AI features (free Gemini key)

- **Ideas** — a chat-style Q&A (meal type → protein → carbs → time → mood) that invents three brand-new dishes for tonight, optionally built around what's in your pantry. One tap drops a suggestion into the editor for review; exact USDA nutrition is matched on save.
- **Import from a link** — paste any recipe URL on the New Recipe page and AI fills the whole form (metric-converted).
- **Fridge Snap** — photograph your fridge or grocery haul on the Pantry page; AI vision reads what's there, you confirm, the pantry fills itself.

### Kitchen features

- **Cook Mode** — fullscreen step player on every recipe: the screen never sleeps, steps swipe like cards, "simmer 20 min" becomes a tappable countdown with an alarm, and ingredients live in a pull-up drawer with servings scaling.
- **Kitchen Diary** — after cooking, log "we made this" with a flame rating, a note, and a victory photo. Recipe pages remember how many times you've cooked something and how it went.

### Install it on your phone (free — no app store)

Deploy once, then on your phone open the site in the browser: **Android/Chrome** → menu → *Install app*; **iPhone/Safari** → Share → *Add to Home Screen*. You get an app icon, fullscreen standalone mode, and the same shared data — no app store account, no fees.

---

## Setup

### 1. Create a free Neon database

1. Sign up at [neon.tech](https://neon.tech) (free tier, scales to zero, no unpausing needed).
2. Create a project (any name, e.g. `salt-and-ember`). Pick the region closest to you.
3. On the project dashboard, open **Connect** and copy **two** connection strings:
   - the **pooled** one (host contains `-pooler`) → this is `DATABASE_URL`
   - the **direct** one (same string without `-pooler`) → this is `DIRECT_URL` (used only for migrations)

### 2. Configure environment

```bash
cp .env.example .env
```

Fill in `.env`:

| Variable | What it is |
|---|---|
| `DATABASE_URL` | Neon **pooled** connection string |
| `DIRECT_URL` | Neon **direct** connection string |
| `NEXTAUTH_SECRET` | run `openssl rand -base64 32` |
| `NEXTAUTH_URL` | `http://localhost:3000` locally; your deployed URL on Vercel |
| `SEED_USER1_*` / `SEED_USER2_*` | name, email, and password for the two of you |
| `FDC_API_KEY` | free key from [fdc.nal.usda.gov/api-key-signup](https://fdc.nal.usda.gov/api-key-signup.html) — works without one (`DEMO_KEY`, rate-limited) but get a key, it takes 30 seconds |
| `GEMINI_API_KEY` | **free** key from [aistudio.google.com/apikey](https://aistudio.google.com/apikey) (no credit card) — powers Ideas, URL import, and Fridge Snap. Any OpenAI-compatible provider works instead via `OPENAI_API_KEY` + `AI_BASE_URL` |
| `BLOB_READ_WRITE_TOKEN` | see step 5 — photos are optional until then |

### 3. Install, migrate, seed

```bash
npm install
npm run db:migrate   # creates all tables in Neon
npm run db:seed      # creates your two accounts + starter tags
```

There is intentionally **no sign-up page** — the seed script is the only way accounts exist. Re-run it any time to change a password.

### 4. Run locally

```bash
npm run dev
```

Open http://localhost:3000 and sign in.

### 5. Deploy to Vercel

1. Push this folder to a GitHub repo, then **Import** it on [vercel.com](https://vercel.com) (framework auto-detected; `prisma generate` runs via postinstall).
2. In the project's **Settings → Environment Variables**, add: `DATABASE_URL`, `DIRECT_URL`, `NEXTAUTH_SECRET`, `NEXTAUTH_URL` (your production URL, e.g. `https://your-app.vercel.app`), `FDC_API_KEY`, `GEMINI_API_KEY`.
3. **Storage → Create Database → Blob** — this adds `BLOB_READ_WRITE_TOKEN` to the project automatically and enables photo uploads.
4. Deploy. Migrations and seeding run against Neon from your machine (step 3), so there's nothing else to click.

---

## How nutrition stays honest

When you save a recipe, each new ingredient is searched against FDC (Foundation + SR Legacy datasets), scored for match confidence, and cached in the `NutritionCache` table (per-100 g nutrients + gram weights for household measures, so `1 cup` or `1 clove` converts correctly). Confident matches are used silently; low-confidence matches are used **but flagged**; misses are excluded from totals and flagged. The recipe page shows exactly how many ingredients are included and gives you a fix panel per flagged item. `npx tsx scripts/verify-core.ts` re-runs the engine's sanity checks against the live USDA API.

## Extending later (AI import, substitutions…)

The architecture keeps this easy: `saveRecipe` in `src/lib/actions.ts` accepts a plain serializable `RecipeInput` — a future AI importer (photo/URL → recipe) just needs to produce that shape and call the same action; nutrition matching happens automatically. FDC search/matching is isolated in `src/lib/fdc.ts`, unit math in `src/lib/units.ts`, and all reads in `src/lib/queries.ts`.

## Scripts

| Command | Does |
|---|---|
| `npm run dev` | dev server |
| `npm run build` | production build |
| `npm run db:migrate` | apply migrations to Neon |
| `npm run db:seed` | create/update the two accounts |
| `npx tsx scripts/verify-core.ts` | test unit math + live USDA integration |
