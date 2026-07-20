/**
 * Read-side data access. TENANT ISOLATION RULE: every function takes the
 * caller's householdId (from the verified session) as its first argument and
 * scopes every query with it — no cross-household reads are possible through
 * this module. The only intentionally shared tables are the global nutrition
 * dictionary (Ingredient/NutritionCache), which contains no user content.
 */
import type { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { addDays, toISODate } from "./format";
import { computeRecipeNutrition } from "./nutrition";
import { toGrams, unitDef, unitKind, type PortionInfo } from "./units";

export interface RecipeFilters {
  q?: string;
  tag?: string;
  cuisine?: string;
  maxTime?: number;
  fav?: boolean;
}

export const cardInclude = {
  tags: { include: { tag: true } },
  createdBy: { select: { id: true, name: true } },
  updatedBy: { select: { id: true, name: true } },
} satisfies Prisma.RecipeInclude;

export async function getRecipes(householdId: string, filters: RecipeFilters) {
  const where: Prisma.RecipeWhereInput = { householdId };
  if (filters.q) {
    where.OR = [
      { title: { contains: filters.q, mode: "insensitive" } },
      { description: { contains: filters.q, mode: "insensitive" } },
      { cuisine: { contains: filters.q, mode: "insensitive" } },
      {
        ingredients: {
          some: { ingredient: { name: { contains: filters.q, mode: "insensitive" } } },
        },
      },
    ];
  }
  if (filters.tag) where.tags = { some: { tag: { name: filters.tag } } };
  if (filters.cuisine) where.cuisine = { equals: filters.cuisine, mode: "insensitive" };
  if (filters.fav) where.isFavorite = true;

  const recipes = await prisma.recipe.findMany({
    where,
    include: cardInclude,
    orderBy: { updatedAt: "desc" },
  });

  if (filters.maxTime) {
    return recipes.filter((r) => r.prepMin + r.cookMin <= filters.maxTime!);
  }
  return recipes;
}

export async function getFacets(householdId: string) {
  const [tags, cuisines] = await Promise.all([
    prisma.tag.findMany({
      where: { householdId },
      orderBy: { name: "asc" },
      include: { _count: { select: { recipes: true } } },
    }),
    prisma.recipe.findMany({
      where: { householdId, cuisine: { not: "" } },
      select: { cuisine: true },
      distinct: ["cuisine"],
      orderBy: { cuisine: "asc" },
    }),
  ]);
  return { tags, cuisines: cuisines.map((c) => c.cuisine) };
}

export async function getRecipe(householdId: string, id: string) {
  return prisma.recipe.findFirst({
    where: { id, householdId },
    include: {
      tags: { include: { tag: true } },
      createdBy: { select: { id: true, name: true } },
      updatedBy: { select: { id: true, name: true } },
      steps: { orderBy: { order: "asc" } },
      ingredients: {
        orderBy: { order: "asc" },
        include: { ingredient: { include: { nutrition: true } } },
      },
      comments: {
        orderBy: { createdAt: "asc" },
        include: { user: { select: { id: true, name: true } } },
      },
      cookLogs: {
        orderBy: { cookedAt: "desc" },
        take: 20,
        include: { user: { select: { id: true, name: true } } },
      },
    },
  });
}

/** Related recipes scored by shared tags (×2), same cuisine (×2), shared ingredients (×1). */
export async function getRelatedRecipes(householdId: string, recipeId: string, limit = 3) {
  const current = await prisma.recipe.findFirst({
    where: { id: recipeId, householdId },
    include: { tags: true, ingredients: { select: { ingredientId: true } } },
  });
  if (!current) return [];

  const tagIds = new Set(current.tags.map((t) => t.tagId));
  const ingIds = new Set(current.ingredients.map((i) => i.ingredientId));

  const others = await prisma.recipe.findMany({
    where: { householdId, id: { not: recipeId } },
    include: {
      ...cardInclude,
      ingredients: { select: { ingredientId: true } },
    },
  });

  return others
    .map((r) => {
      let score = 0;
      for (const t of r.tags) if (tagIds.has(t.tagId)) score += 2;
      if (r.cuisine && r.cuisine.toLowerCase() === current.cuisine.toLowerCase() && r.cuisine !== "")
        score += 2;
      for (const i of r.ingredients) if (ingIds.has(i.ingredientId)) score += 1;
      return { recipe: r, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.recipe);
}

/* ── Pantry ───────────────────────────────────────────────────── */

/** On-hand ingredient ids for a household. */
export async function getPantrySet(householdId: string): Promise<Set<string>> {
  const items = await prisma.pantryItem.findMany({
    where: { householdId },
    select: { ingredientId: true },
  });
  return new Set(items.map((i) => i.ingredientId));
}

/**
 * The household's ingredient universe: everything used in its recipes plus
 * everything explicitly added to the pantry — never other households' names.
 */
export async function getPantryIngredients(householdId: string) {
  const [used, pantry] = await Promise.all([
    prisma.ingredient.findMany({
      where: { recipeLines: { some: { recipe: { householdId } } } },
      select: { id: true, name: true },
    }),
    prisma.pantryItem.findMany({
      where: { householdId },
      include: { ingredient: { select: { id: true, name: true } } },
    }),
  ]);
  const onHand = new Set(pantry.map((p) => p.ingredientId));
  const map = new Map<string, { id: string; name: string; onHand: boolean }>();
  for (const i of used) map.set(i.id, { id: i.id, name: i.name, onHand: onHand.has(i.id) });
  for (const p of pantry)
    map.set(p.ingredient.id, { id: p.ingredient.id, name: p.ingredient.name, onHand: true });
  return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
}

/** "What can I make" — rank household recipes by on-hand coverage. */
export async function getPantryMatches(householdId: string) {
  const [recipes, onHand] = await Promise.all([
    prisma.recipe.findMany({
      where: { householdId },
      include: {
        ...cardInclude,
        ingredients: { include: { ingredient: { select: { id: true, name: true } } } },
      },
    }),
    getPantrySet(householdId),
  ]);

  return recipes
    .map((r) => {
      const total = r.ingredients.length;
      const have = r.ingredients.filter((l) => onHand.has(l.ingredient.id)).length;
      const missing = r.ingredients
        .filter((l) => !onHand.has(l.ingredient.id))
        .map((l) => l.ingredient.name);
      return { recipe: r, total, have, missing, ratio: total ? have / total : 0 };
    })
    .filter((m) => m.total > 0 && m.have > 0)
    .sort((a, b) => b.ratio - a.ratio || a.missing.length - b.missing.length);
}

/* ── Meal plan + shopping consolidation ───────────────────────── */

export async function getWeekPlan(householdId: string, monday: Date) {
  return prisma.mealPlanEntry.findMany({
    where: { householdId, date: { gte: monday, lte: addDays(monday, 6) } },
    include: {
      recipe: {
        select: { id: true, title: true, imageUrl: true, servings: true, prepMin: true, cookMin: true },
      },
    },
    orderBy: { date: "asc" },
  });
}

export interface ConsolidatedItem {
  name: string;
  quantity: number | null;
  unit: string;
}

/** Consolidate a week's planned ingredients (scaled to planned servings). */
export async function consolidateWeek(householdId: string, monday: Date): Promise<ConsolidatedItem[]> {
  const entries = await prisma.mealPlanEntry.findMany({
    where: { householdId, date: { gte: monday, lte: addDays(monday, 6) } },
    include: {
      recipe: {
        include: {
          ingredients: { include: { ingredient: { include: { nutrition: true } } } },
        },
      },
    },
  });

  const acc = new Map<string, { name: string; qty: number; kind: "mass" | "volume" | "count"; unit: string }>();

  for (const entry of entries) {
    const scale = entry.servings / Math.max(1, entry.recipe.servings);
    for (const line of entry.recipe.ingredients) {
      const kind = unitKind(line.unit);
      const name = line.ingredient.name;
      const qty = line.quantity * scale;

      if (kind === "mass") {
        const info: PortionInfo | null = line.ingredient.nutrition
          ? {
              portions: (line.ingredient.nutrition.portions as PortionInfo["portions"]) ?? [],
              density: line.ingredient.nutrition.density,
            }
          : null;
        const { grams } = toGrams(qty, line.unit, info);
        const key = `${name}|g`;
        const cur = acc.get(key) ?? { name, qty: 0, kind: "mass" as const, unit: "g" };
        cur.qty += grams ?? 0;
        acc.set(key, cur);
      } else if (kind === "volume") {
        const def = unitDef(line.unit);
        const ml = qty * (def?.kind === "volume" ? def.toBase : 1);
        const key = `${name}|ml`;
        const cur = acc.get(key) ?? { name, qty: 0, kind: "volume" as const, unit: "ml" };
        cur.qty += ml;
        acc.set(key, cur);
      } else {
        const key = `${name}|${line.unit}`;
        const cur = acc.get(key) ?? { name, qty: 0, kind: "count" as const, unit: line.unit };
        cur.qty += qty;
        acc.set(key, cur);
      }
    }
  }

  return Array.from(acc.values()).map((x) => {
    if (x.kind === "mass") {
      return x.qty >= 1000
        ? { name: x.name, quantity: round2(x.qty / 1000), unit: "kg" }
        : { name: x.name, quantity: Math.round(x.qty), unit: "g" };
    }
    if (x.kind === "volume") {
      return x.qty >= 1000
        ? { name: x.name, quantity: round2(x.qty / 1000), unit: "l" }
        : { name: x.name, quantity: Math.round(x.qty), unit: "ml" };
    }
    return { name: x.name, quantity: round2(x.qty), unit: x.unit };
  });
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/* ── Weekly nutrition (health dashboard) ──────────────────────── */

export interface DayNutrition {
  dateISO: string;
  meals: number;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
}

/**
 * Per-day nutrition of the planned week, assuming one serving per planned
 * meal per person (USDA-derived values from each recipe).
 */
export async function getWeekNutrition(householdId: string, monday: Date): Promise<DayNutrition[]> {
  const entries = await prisma.mealPlanEntry.findMany({
    where: { householdId, date: { gte: monday, lte: addDays(monday, 6) } },
    include: {
      recipe: {
        include: {
          ingredients: { include: { ingredient: { include: { nutrition: true } } } },
        },
      },
    },
  });

  const days: DayNutrition[] = Array.from({ length: 7 }, (_, i) => ({
    dateISO: toISODate(addDays(monday, i)),
    meals: 0,
    calories: 0,
    protein: 0,
    carbs: 0,
    fat: 0,
    fiber: 0,
  }));

  for (const entry of entries) {
    const day = days.find((d) => d.dateISO === toISODate(entry.date));
    if (!day) continue;
    const n = computeRecipeNutrition(entry.recipe.ingredients, entry.recipe.servings);
    day.meals += 1;
    day.calories += n.perServing.calories ?? 0;
    day.protein += n.perServing.protein ?? 0;
    day.carbs += n.perServing.carbs ?? 0;
    day.fat += n.perServing.fat ?? 0;
    day.fiber += n.perServing.fiber ?? 0;
  }
  return days;
}

/* ── Progress (weight trend, streaks, adherence) ─────────────── */

export interface ProgressStats {
  metrics: { id: string; dateISO: string; weightKg: number }[];
  delta30d: number | null;
  cookingStreak: number;
  adherence7d: number; // 0–1: fraction of the last 7 days with planned meals
}

export async function getProgressStats(userId: string, householdId: string): Promise<ProgressStats> {
  const since = new Date();
  since.setUTCDate(since.getUTCDate() - 90);

  // Defensive: if the generated Prisma client predates the BodyMetric model,
  // degrade to empty weight data instead of crashing the whole Health page.
  const bodyMetricClient = (prisma as any).bodyMetric;
  if (!bodyMetricClient) {
    console.error(
      "[health] Prisma client is out of date (no BodyMetric model). Run: npx prisma generate && npm run db:migrate, then restart."
    );
  }

  const [metrics, logs, planned] = await Promise.all([
    bodyMetricClient
      ? (bodyMetricClient.findMany({
          where: { userId, date: { gte: since } },
          orderBy: { date: "asc" },
        }) as ReturnType<typeof prisma.bodyMetric.findMany>)
      : Promise.resolve([]),
    prisma.cookLog.findMany({
      where: { recipe: { householdId } },
      orderBy: { cookedAt: "desc" },
      take: 120,
      select: { cookedAt: true },
    }),
    prisma.mealPlanEntry.findMany({
      where: {
        householdId,
        date: { gte: new Date(Date.now() - 7 * 86400000), lte: new Date() },
      },
      select: { date: true },
    }),
  ]);

  // 30-day weight delta (vs the closest entry ≥25 days back)
  let delta30d: number | null = null;
  if (metrics.length >= 2) {
    const last = metrics[metrics.length - 1];
    const cutoff = new Date(last.date).getTime() - 25 * 86400000;
    const past = [...metrics].reverse().find((m) => new Date(m.date).getTime() <= cutoff);
    if (past) delta30d = Math.round((last.weightKg - past.weightKg) * 10) / 10;
  }

  // Cooking streak: consecutive days (ending today or yesterday) with a cook log
  const dayKeys = new Set(logs.map((l) => toISODate(l.cookedAt)));
  let cookingStreak = 0;
  const cursor = new Date();
  if (!dayKeys.has(toISODate(cursor))) cursor.setUTCDate(cursor.getUTCDate() - 1);
  while (dayKeys.has(toISODate(cursor))) {
    cookingStreak++;
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }

  const plannedDays = new Set(planned.map((p) => toISODate(p.date))).size;

  return {
    metrics: metrics.map((m) => ({ id: m.id, dateISO: toISODate(m.date), weightKg: m.weightKg })),
    delta30d,
    cookingStreak,
    adherence7d: Math.min(1, plannedDays / 7),
  };
}

/* ── Food diary reads ────────────────────────────────────────── */

export async function getDiaryDay(userId: string, dateISO: string) {
  const date = new Date(`${dateISO}T00:00:00.000Z`);
  const [entries, water] = await Promise.all([
    prisma.diaryEntry.findMany({
      where: { userId, date },
      orderBy: { createdAt: "asc" },
    }),
    prisma.waterLog.findUnique({ where: { userId_date: { userId, date } } }),
  ]);
  return { entries, glasses: water?.glasses ?? 0 };
}

/** Per-day diary totals for the last `days` days (report + coach fuel). */
export async function getDiaryWeek(userId: string, monday: Date) {
  const entries = await prisma.diaryEntry.findMany({
    where: { userId, date: { gte: monday, lte: addDays(monday, 6) } },
  });
  const water = await prisma.waterLog.findMany({
    where: { userId, date: { gte: monday, lte: addDays(monday, 6) } },
  });
  const days = Array.from({ length: 7 }, (_, i) => {
    const iso = toISODate(addDays(monday, i));
    const dayEntries = entries.filter((e) => toISODate(e.date) === iso);
    return {
      dateISO: iso,
      calories: Math.round(dayEntries.reduce((s, e) => s + e.calories, 0)),
      protein: Math.round(dayEntries.reduce((s, e) => s + e.protein, 0)),
      entries: dayEntries.length,
    };
  });
  return { days, waterGlasses: water.map((w) => w.glasses) };
}
