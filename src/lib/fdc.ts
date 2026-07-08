/**
 * USDA FoodData Central client + ingredient matching.
 *
 * All nutrition values come from FDC (Foundation + SR Legacy datasets, per
 * 100 g). Results are cached in the NutritionCache table so each distinct
 * food is fetched once. Nothing is ever guessed: when a match scores below
 * the confidence threshold the ingredient is flagged for manual review.
 */
import { prisma } from "./db";
import type { PortionInfo } from "./units";

const FDC_BASE = "https://api.nal.usda.gov/fdc/v1";
const apiKey = () => process.env.FDC_API_KEY || "DEMO_KEY";

/* ── Nutrient extraction (per 100 g) ──────────────────────────── */

export interface NutrientValues {
  calories: number | null;
  protein: number | null;
  fat: number | null;
  satFat: number | null;
  carbs: number | null;
  fiber: number | null;
  sugar: number | null;
  sodium: number | null; // mg
  cholesterol: number | null; // mg
  calcium: number | null; // mg
  iron: number | null; // mg
  potassium: number | null; // mg
  vitaminC: number | null; // mg
}

export const EMPTY_NUTRIENTS: NutrientValues = {
  calories: null, protein: null, fat: null, satFat: null, carbs: null,
  fiber: null, sugar: null, sodium: null, cholesterol: null, calcium: null,
  iron: null, potassium: null, vitaminC: null,
};

/** FDC nutrient IDs, in order of preference. */
const NUTRIENT_IDS: Record<keyof NutrientValues, number[]> = {
  calories: [1008, 2047, 2048],
  protein: [1003],
  fat: [1004],
  satFat: [1258],
  carbs: [1005],
  fiber: [1079],
  sugar: [2000, 1063],
  sodium: [1093],
  cholesterol: [1253],
  calcium: [1087],
  iron: [1089],
  potassium: [1092],
  vitaminC: [1162],
};

function extractNutrients(pairs: { id: number; value: number }[]): NutrientValues {
  const byId = new Map(pairs.map((p) => [p.id, p.value]));
  const out = { ...EMPTY_NUTRIENTS };
  for (const key of Object.keys(NUTRIENT_IDS) as (keyof NutrientValues)[]) {
    for (const id of NUTRIENT_IDS[key]) {
      const v = byId.get(id);
      if (v !== undefined && v !== null) {
        out[key] = v;
        break;
      }
    }
  }
  return out;
}

/* ── API calls ────────────────────────────────────────────────── */

async function fdcFetch(path: string): Promise<any> {
  const sep = path.includes("?") ? "&" : "?";
  const res = await fetch(`${FDC_BASE}${path}${sep}api_key=${apiKey()}`, {
    // Nutrition facts for a given fdcId are stable; cache aggressively.
    next: { revalidate: 86400 },
  });
  if (!res.ok) throw new Error(`FDC ${res.status}: ${await res.text().then((t) => t.slice(0, 200))}`);
  return res.json();
}

export interface FdcSearchHit {
  fdcId: number;
  description: string;
  dataType: string;
  nutrients: NutrientValues;
}

export async function searchFoods(query: string, pageSize = 10): Promise<FdcSearchHit[]> {
  const q = encodeURIComponent(query.trim());
  const data = await fdcFetch(
    `/foods/search?query=${q}&dataType=Foundation,SR%20Legacy&pageSize=${pageSize}`
  );
  return (data.foods ?? []).map((f: any) => ({
    fdcId: f.fdcId,
    description: f.description as string,
    dataType: f.dataType as string,
    nutrients: extractNutrients(
      (f.foodNutrients ?? []).map((n: any) => ({ id: n.nutrientId, value: n.value }))
    ),
  }));
}

/* ── Portion parsing (for volume/count → gram conversion) ─────── */

const VOLUME_ML: Record<string, number> = {
  cup: 236.588,
  tablespoon: 14.7868,
  tbsp: 14.7868,
  teaspoon: 4.92892,
  tsp: 4.92892,
  "fl oz": 29.5735,
  liter: 1000,
  milliliter: 1,
};
const VOLUME_CANON: Record<string, string> = {
  cup: "cup", tablespoon: "tbsp", tbsp: "tbsp", teaspoon: "tsp", tsp: "tsp",
  "fl oz": "floz", liter: "l", milliliter: "ml",
};
const COUNT_CANON: Record<string, string> = {
  clove: "clove", slice: "slice", can: "can", bunch: "bunch", sprig: "sprig",
  piece: "piece", medium: "piece", large: "piece", small: "piece",
  whole: "piece", each: "piece", unit: "piece", egg: "piece", fruit: "piece",
  head: "piece", stalk: "piece", stick: "piece",
};

function parsePortions(foodPortions: any[]): PortionInfo {
  const portions: { unit: string; gramsPerUnit: number }[] = [];
  const densities: number[] = [];

  for (const p of foodPortions ?? []) {
    const gramWeight = Number(p.gramWeight);
    if (!gramWeight || gramWeight <= 0) continue;
    const amount = Number(p.amount) > 0 ? Number(p.amount) : 1;
    const text = [p.measureUnit?.name, p.modifier, p.portionDescription]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();

    let handled = false;
    for (const token of Object.keys(VOLUME_ML)) {
      if (text.includes(token)) {
        const ml = amount * VOLUME_ML[token];
        densities.push(gramWeight / ml);
        const unit = VOLUME_CANON[token];
        if (!portions.some((x) => x.unit === unit)) {
          portions.push({ unit, gramsPerUnit: gramWeight / amount });
        }
        handled = true;
        break;
      }
    }
    if (handled) continue;

    for (const token of Object.keys(COUNT_CANON)) {
      if (new RegExp(`\\b${token}s?\\b`).test(text)) {
        const unit = COUNT_CANON[token];
        if (!portions.some((x) => x.unit === unit)) {
          portions.push({ unit, gramsPerUnit: gramWeight / amount });
        }
        break;
      }
    }
  }

  let density: number | null = null;
  if (densities.length) {
    densities.sort((a, b) => a - b);
    density = densities[Math.floor(densities.length / 2)];
  }
  return { portions, density };
}

/** Full food record: nutrients + portions, from the detail endpoint. */
export async function getFoodFull(fdcId: number): Promise<{
  fdcId: number;
  description: string;
  dataType: string;
  nutrients: NutrientValues;
  portions: PortionInfo;
}> {
  const f = await fdcFetch(`/food/${fdcId}`);
  const nutrients = extractNutrients(
    (f.foodNutrients ?? [])
      .filter((n: any) => n.nutrient?.id != null && n.amount != null)
      .map((n: any) => ({ id: n.nutrient.id, value: n.amount }))
  );
  return {
    fdcId,
    description: f.description ?? "",
    dataType: f.dataType ?? "",
    nutrients,
    portions: parsePortions(f.foodPortions ?? []),
  };
}

/** Fetch + cache a food record in Neon. Returns the cached row. */
export async function ensureCached(fdcId: number) {
  const existing = await prisma.nutritionCache.findUnique({ where: { fdcId } });
  if (existing) return existing;
  const food = await getFoodFull(fdcId);
  return prisma.nutritionCache.upsert({
    where: { fdcId },
    update: {},
    create: {
      fdcId,
      description: food.description,
      dataType: food.dataType,
      nutrients: food.nutrients as object,
      portions: food.portions.portions as object[],
      density: food.portions.density,
    },
  });
}

/* ── Matching ─────────────────────────────────────────────────── */

const STOPWORDS = new Set(["of", "and", "the", "a", "an", "fresh", "raw", "large", "small", "medium"]);

function tokens(s: string): string[] {
  return s
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter((t) => t.length > 1 && !STOPWORDS.has(t))
    .map((t) => (t.endsWith("es") && t.length > 4 ? t.slice(0, -2) : t.endsWith("s") && t.length > 3 ? t.slice(0, -1) : t));
}

/** 0–1 confidence that an FDC description matches the ingredient name. */
export function scoreMatch(query: string, description: string): number {
  const q = tokens(query);
  const d = tokens(description);
  if (!q.length || !d.length) return 0;
  const dSet = new Set(d);
  const hit = q.filter((t) => dSet.has(t)).length;
  let score = hit / q.length;
  if (q[0] === d[0]) score += 0.15; // description leads with the ingredient
  const extra = Math.max(0, d.length - q.length - 2);
  score -= Math.min(0.2, extra * 0.03); // long, qualified descriptions are riskier
  return Math.max(0, Math.min(1, score));
}

export const MATCH_THRESHOLD = 0.62;
export const LOW_THRESHOLD = 0.35;

/**
 * Match one ingredient against FDC, cache its nutrition, and record the
 * confidence on the Ingredient row. Never throws — failures leave the
 * ingredient UNMATCHED (visibly flagged in the UI, retryable).
 */
export async function resolveIngredient(ingredientId: string): Promise<void> {
  const ingredient = await prisma.ingredient.findUnique({ where: { id: ingredientId } });
  if (!ingredient) return;
  // Manual entries and confirmed matches are never overwritten automatically.
  if (ingredient.matchStatus === "MANUAL" || ingredient.matchStatus === "MATCHED") return;

  try {
    const hits = await searchFoods(ingredient.name, 10);
    if (!hits.length) {
      await prisma.ingredient.update({
        where: { id: ingredientId },
        data: { matchStatus: "UNMATCHED", matchScore: 0, fdcId: null },
      });
      return;
    }

    let best = hits[0];
    let bestScore = -1;
    for (const hit of hits) {
      const s = scoreMatch(ingredient.name, hit.description) + (hit.dataType === "Foundation" ? 0.06 : 0);
      if (s > bestScore) {
        bestScore = s;
        best = hit;
      }
    }

    if (bestScore < LOW_THRESHOLD) {
      await prisma.ingredient.update({
        where: { id: ingredientId },
        data: { matchStatus: "UNMATCHED", matchScore: bestScore, fdcId: null },
      });
      return;
    }

    await ensureCached(best.fdcId);
    await prisma.ingredient.update({
      where: { id: ingredientId },
      data: {
        fdcId: best.fdcId,
        matchScore: Math.min(1, bestScore),
        matchStatus: bestScore >= MATCH_THRESHOLD ? "MATCHED" : "LOW_CONFIDENCE",
      },
    });
  } catch (err) {
    console.error(`FDC resolve failed for "${ingredient.name}":`, err);
    await prisma.ingredient.update({
      where: { id: ingredientId },
      data: { matchStatus: "UNMATCHED" },
    });
  }
}
