"use server";

/** All mutations. Every action requires a signed-in user. */
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "./auth";
import { prisma } from "./db";
import { ensureCached, resolveIngredient, type NutrientValues } from "./fdc";
import { consolidateWeek } from "./queries";
import { normalizeUnit } from "./units";

/* ── Recipes ──────────────────────────────────────────────────── */

const RecipeInputSchema = z.object({
  id: z.string().optional(),
  title: z.string().trim().min(1, "Give it a title").max(160),
  description: z.string().trim().max(2000).default(""),
  cuisine: z.string().trim().max(60).default(""),
  servings: z.coerce.number().int().min(1).max(64),
  prepMin: z.coerce.number().int().min(0).max(6000).default(0),
  cookMin: z.coerce.number().int().min(0).max(6000).default(0),
  imageUrl: z.string().url().nullable().optional(),
  tags: z.array(z.string().trim().toLowerCase().min(1).max(40)).max(12).default([]),
  steps: z.array(z.string().trim().min(1).max(2000)).min(1, "Add at least one step").max(40),
  ingredients: z
    .array(
      z.object({
        quantity: z.coerce.number().positive().max(100000),
        unit: z.string().trim().min(1).max(24),
        name: z.string().trim().min(1).max(120),
        note: z.string().trim().max(160).default(""),
      })
    )
    .min(1, "Add at least one ingredient")
    .max(60),
});

export type RecipeInput = z.input<typeof RecipeInputSchema>;

export async function saveRecipe(raw: RecipeInput): Promise<{ error?: string }> {
  const user = await requireUser();
  const parsed = RecipeInputSchema.safeParse(raw);
  if (!parsed.success) {
    return { error: parsed.error.errors[0]?.message ?? "Invalid recipe" };
  }
  const input = parsed.data;

  // Upsert ingredient rows by normalized name.
  const ingredientIds: string[] = [];
  for (const line of input.ingredients) {
    const name = line.name.toLowerCase().trim();
    const ing = await prisma.ingredient.upsert({
      where: { name },
      update: {},
      create: { name },
    });
    ingredientIds.push(ing.id);
  }

  const core = {
    title: input.title,
    description: input.description,
    cuisine: input.cuisine,
    servings: input.servings,
    prepMin: input.prepMin,
    cookMin: input.cookMin,
    imageUrl: input.imageUrl ?? null,
  };

  let recipeId = input.id;
  if (recipeId) {
    const exists = await prisma.recipe.findUnique({ where: { id: recipeId }, select: { id: true } });
    if (!exists) return { error: "Recipe not found" };
    await prisma.recipe.update({
      where: { id: recipeId },
      data: {
        ...core,
        updatedById: user.id,
        steps: { deleteMany: {} },
        ingredients: { deleteMany: {} },
        tags: { deleteMany: {} },
      },
    });
  } else {
    const created = await prisma.recipe.create({
      data: { ...core, createdById: user.id },
    });
    recipeId = created.id;
  }

  // Steps
  await prisma.recipeStep.createMany({
    data: input.steps.map((text, i) => ({ recipeId: recipeId!, order: i, text })),
  });

  // Tags
  for (const name of Array.from(new Set(input.tags))) {
    const tag = await prisma.tag.upsert({ where: { name }, update: {}, create: { name } });
    await prisma.recipeTag.create({ data: { recipeId: recipeId!, tagId: tag.id } });
  }

  // Ingredient lines
  await prisma.recipeIngredient.createMany({
    data: input.ingredients.map((line, i) => ({
      recipeId: recipeId!,
      ingredientId: ingredientIds[i],
      quantity: line.quantity,
      unit: normalizeUnit(line.unit),
      note: line.note,
      order: i,
    })),
  });

  // Nutrition: match any ingredient not yet resolved against USDA FDC.
  const pending = await prisma.ingredient.findMany({
    where: { id: { in: ingredientIds }, matchStatus: "PENDING" },
    select: { id: true },
  });
  await Promise.allSettled(pending.map((p) => resolveIngredient(p.id)));

  revalidatePath("/recipes");
  revalidatePath(`/recipes/${recipeId}`);
  revalidatePath("/");
  redirect(`/recipes/${recipeId}`);
}

export async function deleteRecipe(id: string) {
  await requireUser();
  await prisma.recipe.delete({ where: { id } });
  revalidatePath("/recipes");
  revalidatePath("/");
  redirect("/recipes");
}

export async function toggleFavorite(id: string) {
  await requireUser();
  const r = await prisma.recipe.findUnique({ where: { id }, select: { isFavorite: true } });
  if (!r) return;
  await prisma.recipe.update({ where: { id }, data: { isFavorite: !r.isFavorite } });
  revalidatePath("/recipes");
  revalidatePath(`/recipes/${id}`);
  revalidatePath("/");
}

/* ── Comments ─────────────────────────────────────────────────── */

export async function addComment(recipeId: string, body: string) {
  const user = await requireUser();
  const text = body.trim();
  if (!text || text.length > 2000) return;
  await prisma.comment.create({ data: { recipeId, userId: user.id, body: text } });
  revalidatePath(`/recipes/${recipeId}`);
}

export async function deleteComment(commentId: string) {
  const user = await requireUser();
  const c = await prisma.comment.findUnique({ where: { id: commentId } });
  if (!c || c.userId !== user.id) return;
  await prisma.comment.delete({ where: { id: commentId } });
  revalidatePath(`/recipes/${c.recipeId}`);
}

/* ── Nutrition match fixes ────────────────────────────────────── */

export async function fixMatch(ingredientId: string, fdcId: number, recipeId?: string) {
  await requireUser();
  await ensureCached(fdcId);
  await prisma.ingredient.update({
    where: { id: ingredientId },
    data: { fdcId, matchStatus: "MATCHED", matchScore: 1, manualNutrition: undefined },
  });
  if (recipeId) revalidatePath(`/recipes/${recipeId}`);
}

const ManualNutritionSchema = z.object({
  calories: z.coerce.number().min(0).max(900),
  protein: z.coerce.number().min(0).max(100).nullable().default(null),
  fat: z.coerce.number().min(0).max(100).nullable().default(null),
  carbs: z.coerce.number().min(0).max(100).nullable().default(null),
  fiber: z.coerce.number().min(0).max(100).nullable().default(null),
  sugar: z.coerce.number().min(0).max(100).nullable().default(null),
  sodium: z.coerce.number().min(0).max(40000).nullable().default(null),
});

export async function setManualNutrition(
  ingredientId: string,
  values: Partial<NutrientValues>,
  recipeId?: string
) {
  await requireUser();
  const parsed = ManualNutritionSchema.safeParse(values);
  if (!parsed.success) return { error: "Values look off — they should be per 100 g." };
  await prisma.ingredient.update({
    where: { id: ingredientId },
    data: { manualNutrition: parsed.data as object, matchStatus: "MANUAL", fdcId: null },
  });
  if (recipeId) revalidatePath(`/recipes/${recipeId}`);
  return {};
}

export async function retryMatch(ingredientId: string, recipeId?: string) {
  await requireUser();
  await prisma.ingredient.update({
    where: { id: ingredientId },
    data: { matchStatus: "PENDING" },
  });
  await resolveIngredient(ingredientId);
  if (recipeId) revalidatePath(`/recipes/${recipeId}`);
}

/* ── Kitchen diary (cook logs) ────────────────────────────────── */

export async function logCook(
  recipeId: string,
  rating: number,
  note: string,
  photoUrl?: string | null
) {
  const user = await requireUser();
  const r = Math.max(1, Math.min(5, Math.round(rating)));
  await prisma.cookLog.create({
    data: {
      recipeId,
      userId: user.id,
      rating: r,
      note: note.trim().slice(0, 1000),
      photoUrl: photoUrl || null,
    },
  });
  revalidatePath(`/recipes/${recipeId}`);
  revalidatePath("/");
}

export async function deleteCookLog(logId: string) {
  const user = await requireUser();
  const log = await prisma.cookLog.findUnique({ where: { id: logId } });
  if (!log || log.userId !== user.id) return;
  await prisma.cookLog.delete({ where: { id: logId } });
  revalidatePath(`/recipes/${log.recipeId}`);
  revalidatePath("/");
}

/* ── Pantry ───────────────────────────────────────────────────── */

export async function setOnHand(ingredientId: string, onHand: boolean) {
  await requireUser();
  await prisma.ingredient.update({ where: { id: ingredientId }, data: { onHand } });
  revalidatePath("/pantry");
}

export async function addPantryIngredient(name: string) {
  await requireUser();
  const clean = name.toLowerCase().trim();
  if (!clean) return;
  await prisma.ingredient.upsert({
    where: { name: clean },
    update: { onHand: true },
    create: { name: clean, onHand: true },
  });
  revalidatePath("/pantry");
}

/** Bulk-add detected ingredients (Fridge Snap) as on-hand. */
export async function addManyPantry(names: string[]) {
  await requireUser();
  const clean = Array.from(
    new Set(names.map((n) => n.toLowerCase().trim()).filter((n) => n && n.length <= 80))
  ).slice(0, 40);
  for (const name of clean) {
    await prisma.ingredient.upsert({
      where: { name },
      update: { onHand: true },
      create: { name, onHand: true },
    });
  }
  revalidatePath("/pantry");
  return { added: clean.length };
}

export async function clearPantry() {
  await requireUser();
  await prisma.ingredient.updateMany({ where: { onHand: true }, data: { onHand: false } });
  revalidatePath("/pantry");
}

/* ── Meal plan ────────────────────────────────────────────────── */

export async function addPlanEntry(dateISO: string, slot: "BREAKFAST" | "LUNCH" | "DINNER", recipeId: string, servings: number) {
  await requireUser();
  await prisma.mealPlanEntry.create({
    data: {
      date: new Date(`${dateISO}T00:00:00.000Z`),
      slot,
      recipeId,
      servings: Math.max(1, Math.min(32, Math.round(servings))),
    },
  });
  revalidatePath("/plan");
}

export async function removePlanEntry(id: string) {
  await requireUser();
  await prisma.mealPlanEntry.delete({ where: { id } }).catch(() => {});
  revalidatePath("/plan");
}

/* ── Shopping list ────────────────────────────────────────────── */

export async function addShoppingItem(name: string, quantity?: number | null, unit?: string) {
  await requireUser();
  const clean = name.trim();
  if (!clean) return;
  await prisma.shoppingListItem.create({
    data: { name: clean, quantity: quantity ?? null, unit: unit?.trim() ?? "" },
  });
  revalidatePath("/shopping");
}

export async function toggleShoppingItem(id: string, checked: boolean) {
  await requireUser();
  await prisma.shoppingListItem.update({ where: { id }, data: { checked } }).catch(() => {});
  revalidatePath("/shopping");
}

export async function deleteShoppingItem(id: string) {
  await requireUser();
  await prisma.shoppingListItem.delete({ where: { id } }).catch(() => {});
  revalidatePath("/shopping");
}

export async function clearCheckedItems() {
  await requireUser();
  await prisma.shoppingListItem.deleteMany({ where: { checked: true } });
  revalidatePath("/shopping");
}

/** Consolidates the given week's planned recipes into the shared shopping list. */
export async function generateShoppingFromWeek(mondayISO: string): Promise<{ added: number }> {
  await requireUser();
  const monday = new Date(`${mondayISO}T00:00:00.000Z`);
  const items = await consolidateWeek(monday);
  if (items.length) {
    await prisma.shoppingListItem.createMany({
      data: items.map((i) => ({ name: i.name, quantity: i.quantity, unit: i.unit })),
    });
  }
  revalidatePath("/shopping");
  return { added: items.length };
}
