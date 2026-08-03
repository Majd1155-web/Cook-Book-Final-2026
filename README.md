# Salt & Ember

A multi-household cookbook platform — recipes with real USDA nutrition, AI import from Instagram reels/TikTok/YouTube/websites/screenshots, meal planning, shared shopping lists, an evidence-based health hub with an AI nutrition coach, and a kitchen-first cooking mode. Installable on any phone as a free PWA.

Branding lives in `src/lib/config.ts`.

## Feature tour

**Recipes & nutrition.** Metric-first editor, live servings scaling, metric ⇄ US toggle. Nutrition (macros + key micronutrients) comes from the **USDA FoodData Central API**, cached in Neon, computed per serving with correct gram conversion from FDC portion data. Uncertain matches are flagged with a fix panel — never silently guessed.

**Import from anywhere.** Paste an **Instagram reel**, TikTok, YouTube, or any recipe URL — the AI reads the public caption + cover image and rebuilds the recipe in the editor (reconstructed recipes are labeled as such). No caption? Screenshot the recipe and use **Import from screenshot**. Regular recipe sites are parsed via their text and schema.org data.

**AI chef & pantry.** The Ideas wizard interviews you (meal, protein, carbs, time, mood) and invents three new dishes, optionally from what's on hand. Fridge Snap photographs your fridge and fills the pantry via AI vision.

**Health hub.** Per-member health profile → published-science targets (Mifflin–St Jeor BMR/TDEE, ISSN protein ranges, IOM fiber, DGA sodium, WHO sugar caps), a weekly dashboard measuring your actual meal plan against them, and an **AI nutrition coach** that sees your targets, planned week, and cooking history. Free today; structured so it can become a paid tier later (it's the most expensive feature to run). Coach chats and health profiles are private per member.

**Kitchen mode.** Fullscreen step player: screen stays awake, steps swipe, "simmer 20 min" becomes a tappable alarm, ingredients in a pull-up drawer. Finish → log it in the Kitchen Diary (rating, note, photo).

## Multi-tenancy & security

- **Households are the tenant.** Every user belongs to exactly one household; recipes, tags, pantry, meal plans, shopping lists, comments, and cook logs are scoped to it. Signing up either creates a new household (you become OWNER) or joins one via an 8-character **invite code** (rotatable on the Household page).
- **Isolation is enforced in the data layer**: every query in `src/lib/queries.ts` and every mutation in `src/lib/actions.ts` takes the household from the *verified session JWT* — never from client input — and filters with it. Ownership is asserted before nested writes. The only shared tables are the global nutrition dictionary (ingredient names + USDA data — no user content).
- **Sessions expire after 10 hours** (`SESSION_MAX_AGE_HOURS`). Passwords are bcrypt-hashed (cost 12). All pages and APIs except login/signup/PWA assets are gated by middleware.
- Public signup can be disabled with `ALLOW_SIGNUPS=false`.
- Existing single-household data is migrated automatically into a "legacy" household — nothing is lost on upgrade.

## Setup

1. **Neon:** create a free project at [neon.tech](https://neon.tech); copy the pooled (`DATABASE_URL`) and direct (`DIRECT_URL`) connection strings.
2. **Env:** `cp .env.example .env` and fill it in. Free keys: [FDC](https://fdc.nal.usda.gov/api-key-signup.html), [Gemini](https://aistudio.google.com/apikey) (no credit card).
3. **Install & migrate:** `npm install && npm run db:migrate && npm run db:seed` (seed creates your household + two accounts and prints the invite code).
4. **Run:** `npm run dev` → http://localhost:3000. New people can now also self-register at `/signup`.
5. **Deploy:** push to GitHub → import on Vercel → add all env vars (set `NEXTAUTH_URL` to the production URL) → **Storage → Blob** for photo uploads → deploy. Install on phones from the browser (Android: *Install app*; iPhone: Share → *Add to Home Screen*) — free, no app store.

**Upgrading an existing deployment:** run `npm run db:migrate` once against Neon — the households migration backfills your current data safely.

## Switching databases (Neon ⇄ Supabase ⇄ any Postgres)

The app is provider-agnostic Postgres — no Neon-specific features are used. To move to
Supabase (or anywhere): create the project, swap `DATABASE_URL` and `DIRECT_URL` in `.env`
using the Supabase template in `.env.example` (the pooler URL needs `?pgbouncer=true`), then
run `npx prisma migrate deploy` to create the schema and `npm run db:seed` for accounts.
To carry existing data across, pipe a dump between the two direct URLs:
`pg_dump "<old DIRECT_URL>" | psql "<new DIRECT_URL>"` — then deploy with the new variables.
Photos (Vercel Blob) and auth (NextAuth) are independent of the database choice and need no
changes; if you later want Supabase Storage for photos, only `/api/upload` would change.

## Where the health numbers come from

BMR via Mifflin–St Jeor (Mifflin et al., 1990); TDEE via standard activity factors; protein via ISSN Position Stand 1.4–2.0 g/kg (Jäger et al., 2017); fiber 14 g/1,000 kcal (IOM DRI); sodium <2,300 mg (Dietary Guidelines for Americans 2020–2025); free sugars <10% energy (WHO 2015). The coach is instructed to stay within these sources, cite them, and defer medical questions to professionals. This is general nutrition information, not medical advice.

## Scripts

| Command | Does |
|---|---|
| `npm run dev` / `npm run build` | dev server / production build |
| `npm run db:migrate` | apply migrations to Neon |
| `npm run db:seed` | create household + starter accounts |
| `npx tsx scripts/verify-core.ts` | test unit math + live USDA integration |

## Roadmap ideas

Native app-store wrapper (Capacitor over this codebase), paid Coach tier (Stripe), barcode scanning for pantry, per-household nutrition overrides, offline recipe cache via service worker, Postgres row-level security once connections move off the shared pooler.
