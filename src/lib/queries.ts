/** Read-side data access: browse/search, related recipes, pantry matches, plan. */
import type { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { addDays } from "./format";
import { toGrams, unitKind, unitLabel, type PortionInfo } from "./units";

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

export async function getRecipes(filters: RecipeFilters) {
  const where: Prisma.RecipeWhereInput = {};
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

export async function getFacets() {
  const [tags, cuisines] = await Promise.all([
    prisma.tag.findMany({
      orderBy: { name: "asc" },
      include: { _count: { select: { recipes: true } } },
    }),
    prisma.recipe.findMany({
      where: { cuisine: { not: "" } },
      select: { cuisine: true },
      distinct: ["cuisine"],
      orderBy: { cuisine: "asc" },
    }),
  ]);
  return { tags, cuisines: cuisines.map((c) => c.cuisine) };
}

export async function getRecipe(id: string) {
  return prisma.recipe.findUnique({
    where: { id },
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
export async function getRelatedRecipes(recipeId: string, limit = 3) {
  const current = await prisma.recipe.findUnique({
    where: { id: recipeId },
    include: { tags: true, ingredients: { select: { ingredientId: true } } },
  });
  if (!current) return [];

  const tagIds = new Set(current.tags.map((t) => t.tagId));
  const ingIds = new Set(current.ingredients.map((i) => i.ingredientId));

  const others = await prisma.recipe.findMany({
    where: { id: { not: recipeId } },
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

/** "What can I make" — rank recipes by how many ingredients are on hand. */
export async function getPantryMatches() {
  const recipes = await prisma.recipe.findMany({
    include: {
      ...cardInclude,
      ingredients: { include: { ingredient: { select: { id: true, name: true, onHand: true } } } },
    },
  });

  return recipes
    .map((r) => {
      const total = r.ingredients.length;
      const have = r.ingredients.filter((l) => l.ingredient.onHand).length;
      const missing = r.ingredients
        .filter((l) => !l.ingredient.onHand)
        .map((l) => l.ingredient.name);
      return { recipe: r, total, have, missing, ratio: total ? have / total : 0 };
    })
    .filter((m) => m.total > 0 && m.have > 0)
    .sort((a, b) => b.ratio - a.ratio || a.missing.length - b.missing.length);
}

export async function getAllIngredients() {
  return prisma.ingredient.findMany({ orderBy: { name: "asc" } });
}

/* ── Meal plan + shopping consolidation ───────────────────────── */

export async function getWeekPlan(monday: Date) {
  return prisma.mealPlanEntry.findMany({
    where: { date: { gte: monday, lte: addDays(monday, 6) } },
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

/**
 * Consolidate ingredient lines across planned recipes, scaled to planned
 * servings. Masses are summed in grams, volumes in ml, counts per unit.
 */
export async function consolidateWeek(monday: Date): Promise<ConsolidatedItem[]> {
  const entries = await prisma.mealPlanEntry.findMany({
    where: { date: { gte: monday, lte: addDays(monday, 6) } },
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
        const def = unitLabel(line.unit);
        // sum in ml
        const ml = qty * (unitToMl(line.unit) ?? 1);
        const key = `${name}|ml`;
        const cur = acc.get(key) ?? { name, qty: 0, kind: "volume" as const, unit: "ml" };
        cur.qty += ml;
        acc.set(key, cur);
        void def;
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

import { unitDef } from "./units";
function unitToMl(unit: string): number | null {
  const def = unitDef(unit);
  return def?.kind === "volume" ? def.toBase : null;
}
function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
