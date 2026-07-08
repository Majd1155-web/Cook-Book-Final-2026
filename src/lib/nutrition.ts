/**
 * Recipe nutrition math. Combines cached FDC data (per 100 g) with the
 * unit-conversion engine to produce per-recipe and per-serving totals,
 * plus explicit warnings for anything that couldn't be computed reliably.
 */
import type { Ingredient, NutritionCache, RecipeIngredient } from "@prisma/client";
import { EMPTY_NUTRIENTS, type NutrientValues } from "./fdc";
import { toGrams, type PortionInfo } from "./units";

export type LineWithNutrition = RecipeIngredient & {
  ingredient: Ingredient & { nutrition: NutritionCache | null };
};

export interface NutritionWarning {
  ingredientId: string;
  ingredientName: string;
  kind: "unmatched" | "low-confidence" | "no-conversion" | "approx-volume";
  message: string;
}

export interface RecipeNutrition {
  total: NutrientValues;
  perServing: NutrientValues;
  warnings: NutritionWarning[];
  /** fraction of lines fully included in totals, 0–1 */
  coverage: number;
  includedLines: number;
  totalLines: number;
}

function per100ForIngredient(
  ing: Ingredient & { nutrition: NutritionCache | null }
): NutrientValues | null {
  if (ing.matchStatus === "MANUAL" && ing.manualNutrition) {
    return { ...EMPTY_NUTRIENTS, ...(ing.manualNutrition as Partial<NutrientValues>) };
  }
  if (ing.nutrition && (ing.matchStatus === "MATCHED" || ing.matchStatus === "LOW_CONFIDENCE")) {
    return ing.nutrition.nutrients as unknown as NutrientValues;
  }
  return null;
}

function portionInfoFor(
  ing: Ingredient & { nutrition: NutritionCache | null }
): PortionInfo | null {
  if (!ing.nutrition) return null;
  return {
    portions: (ing.nutrition.portions as PortionInfo["portions"]) ?? [],
    density: ing.nutrition.density,
  };
}

export function computeRecipeNutrition(
  lines: LineWithNutrition[],
  servings: number
): RecipeNutrition {
  const total: NutrientValues = { ...EMPTY_NUTRIENTS };
  const warnings: NutritionWarning[] = [];
  let included = 0;

  for (const line of lines) {
    const ing = line.ingredient;
    const per100 = per100ForIngredient(ing);

    if (!per100) {
      warnings.push({
        ingredientId: ing.id,
        ingredientName: ing.name,
        kind: "unmatched",
        message: `“${ing.name}” has no nutrition match — fix it below to include it.`,
      });
      continue;
    }

    const { grams, approx } = toGrams(line.quantity, line.unit, portionInfoFor(ing));
    if (grams == null) {
      warnings.push({
        ingredientId: ing.id,
        ingredientName: ing.name,
        kind: "no-conversion",
        message: `Couldn't convert ${line.quantity} ${line.unit} of “${ing.name}” to grams — enter a gram amount or fix the match.`,
      });
      continue;
    }

    if (ing.matchStatus === "LOW_CONFIDENCE") {
      warnings.push({
        ingredientId: ing.id,
        ingredientName: ing.name,
        kind: "low-confidence",
        message: `“${ing.name}” matched “${ing.nutrition?.description}” with low confidence — worth confirming.`,
      });
    }
    if (approx) {
      warnings.push({
        ingredientId: ing.id,
        ingredientName: ing.name,
        kind: "approx-volume",
        message: `Volume→weight for “${ing.name}” used water density (no FDC portion data).`,
      });
    }

    const factor = grams / 100;
    for (const key of Object.keys(total) as (keyof NutrientValues)[]) {
      const v = per100[key];
      if (v != null) total[key] = (total[key] ?? 0) + v * factor;
    }
    included++;
  }

  const s = Math.max(1, servings);
  const perServing: NutrientValues = { ...EMPTY_NUTRIENTS };
  for (const key of Object.keys(total) as (keyof NutrientValues)[]) {
    perServing[key] = total[key] == null ? null : total[key]! / s;
  }

  return {
    total,
    perServing,
    warnings,
    coverage: lines.length ? included / lines.length : 1,
    includedLines: included,
    totalLines: lines.length,
  };
}
