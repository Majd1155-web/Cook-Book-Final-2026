"use server";

/**
 * All mutations. TENANT ISOLATION RULE: every action derives householdId from
 * the verified session (never from client input) and scopes reads/writes
 * with it; cross-household rows are unreachable (updateMany/deleteMany with
 * householdId, or explicit ownership assertions before nested writes).
 */
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "./auth";
import { prisma } from "./db";
import { ensureCached, resolveIngredient, type NutrientValues } from "./fdc";
import { makeInviteCode } from "./invite";
import { consolidateWeek } from "./queries";
import { normalizeUnit } from "./units";

/** Throws unless the recipe belongs to the caller's household. */
async function assertRecipeInHousehold(recipeId: string, householdId: string) {
  const r = await prisma.recipe.findFirst({
    where: { id: recipeId, householdId },
    select: { id: true },
  });
  if (!r) throw new Error("Recipe not found");
}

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

  // Upsert ingredient rows by normalized name (global nutrition dictionary).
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
    const exists = await prisma.recipe.findFirst({
      where: { id: recipeId, householdId: user.householdId },
      select: { id: true },
    });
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
      data: { ...core, createdById: user.id, householdId: user.householdId },
    });
    recipeId = created.id;
  }

  await prisma.recipeStep.createMany({
    data: input.steps.map((text, i) => ({ recipeId: recipeId!, order: i, text })),
  });

  for (const name of Array.from(new Set(input.tags))) {
    const tag = await prisma.tag.upsert({
      where: { householdId_name: { householdId: user.householdId, name } },
      update: {},
      create: { householdId: user.householdId, name },
    });
    await prisma.recipeTag.create({ data: { recipeId: recipeId!, tagId: tag.id } });
  }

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
  const user = await requireUser();
  await prisma.recipe.deleteMany({ where: { id, householdId: user.householdId } });
  revalidatePath("/recipes");
  revalidatePath("/");
  redirect("/recipes");
}

export async function toggleFavorite(id: string) {
  const user = await requireUser();
  const r = await prisma.recipe.findFirst({
    where: { id, householdId: user.householdId },
    select: { isFavorite: true },
  });
  if (!r) return;
  await prisma.recipe.updateMany({
    where: { id, householdId: user.householdId },
    data: { isFavorite: !r.isFavorite },
  });
  revalidatePath("/recipes");
  revalidatePath(`/recipes/${id}`);
  revalidatePath("/");
}

/* ── Comments ─────────────────────────────────────────────────── */

export async function addComment(recipeId: string, body: string) {
  const user = await requireUser();
  const text = body.trim();
  if (!text || text.length > 2000) return;
  await assertRecipeInHousehold(recipeId, user.householdId);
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

/* ── Nutrition match fixes (shared dictionary) ────────────────── */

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
  await assertRecipeInHousehold(recipeId, user.householdId);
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

/* ── Pantry (household-scoped) ────────────────────────────────── */

export async function setOnHand(ingredientId: string, onHand: boolean) {
  const user = await requireUser();
  if (onHand) {
    await prisma.pantryItem.upsert({
      where: {
        householdId_ingredientId: { householdId: user.householdId, ingredientId },
      },
      update: {},
      create: { householdId: user.householdId, ingredientId },
    });
  } else {
    await prisma.pantryItem.deleteMany({
      where: { householdId: user.householdId, ingredientId },
    });
  }
  revalidatePath("/pantry");
}

export async function addPantryIngredient(name: string) {
  const user = await requireUser();
  const clean = name.toLowerCase().trim();
  if (!clean || clean.length > 80) return;
  const ing = await prisma.ingredient.upsert({
    where: { name: clean },
    update: {},
    create: { name: clean },
  });
  await prisma.pantryItem.upsert({
    where: { householdId_ingredientId: { householdId: user.householdId, ingredientId: ing.id } },
    update: {},
    create: { householdId: user.householdId, ingredientId: ing.id },
  });
  revalidatePath("/pantry");
}

/** Bulk-add detected ingredients (Fridge Snap) as on-hand. */
export async function addManyPantry(names: string[]) {
  const user = await requireUser();
  const clean = Array.from(
    new Set(names.map((n) => n.toLowerCase().trim()).filter((n) => n && n.length <= 80))
  ).slice(0, 40);
  for (const name of clean) {
    const ing = await prisma.ingredient.upsert({
      where: { name },
      update: {},
      create: { name },
    });
    await prisma.pantryItem.upsert({
      where: { householdId_ingredientId: { householdId: user.householdId, ingredientId: ing.id } },
      update: {},
      create: { householdId: user.householdId, ingredientId: ing.id },
    });
  }
  revalidatePath("/pantry");
  return { added: clean.length };
}

export async function clearPantry() {
  const user = await requireUser();
  await prisma.pantryItem.deleteMany({ where: { householdId: user.householdId } });
  revalidatePath("/pantry");
}

/* ── Meal plan ────────────────────────────────────────────────── */

export async function addPlanEntry(
  dateISO: string,
  slot: "BREAKFAST" | "LUNCH" | "DINNER",
  recipeId: string,
  servings: number
) {
  const user = await requireUser();
  await assertRecipeInHousehold(recipeId, user.householdId);
  await prisma.mealPlanEntry.create({
    data: {
      householdId: user.householdId,
      date: new Date(`${dateISO}T00:00:00.000Z`),
      slot,
      recipeId,
      servings: Math.max(1, Math.min(32, Math.round(servings))),
    },
  });
  revalidatePath("/plan");
}

export async function removePlanEntry(id: string) {
  const user = await requireUser();
  await prisma.mealPlanEntry.deleteMany({ where: { id, householdId: user.householdId } });
  revalidatePath("/plan");
}

/* ── Shopping list ────────────────────────────────────────────── */

export async function addShoppingItem(name: string, quantity?: number | null, unit?: string) {
  const user = await requireUser();
  const clean = name.trim();
  if (!clean) return;
  await prisma.shoppingListItem.create({
    data: {
      householdId: user.householdId,
      name: clean,
      quantity: quantity ?? null,
      unit: unit?.trim() ?? "",
    },
  });
  revalidatePath("/shopping");
}

export async function toggleShoppingItem(id: string, checked: boolean) {
  const user = await requireUser();
  await prisma.shoppingListItem.updateMany({
    where: { id, householdId: user.householdId },
    data: { checked },
  });
  revalidatePath("/shopping");
}

export async function deleteShoppingItem(id: string) {
  const user = await requireUser();
  await prisma.shoppingListItem.deleteMany({ where: { id, householdId: user.householdId } });
  revalidatePath("/shopping");
}

export async function clearCheckedItems() {
  const user = await requireUser();
  await prisma.shoppingListItem.deleteMany({
    where: { householdId: user.householdId, checked: true },
  });
  revalidatePath("/shopping");
}

export async function generateShoppingFromWeek(mondayISO: string): Promise<{ added: number }> {
  const user = await requireUser();
  const monday = new Date(`${mondayISO}T00:00:00.000Z`);
  const items = await consolidateWeek(user.householdId, monday);
  if (items.length) {
    await prisma.shoppingListItem.createMany({
      data: items.map((i) => ({
        householdId: user.householdId,
        name: i.name,
        quantity: i.quantity,
        unit: i.unit,
      })),
    });
  }
  revalidatePath("/shopping");
  return { added: items.length };
}

/* ── Household management ─────────────────────────────────────── */

export async function renameHousehold(name: string) {
  const user = await requireUser();
  if (user.role !== "OWNER") return { error: "Only the kitchen owner can rename it." };
  const clean = name.trim().slice(0, 60);
  if (!clean) return { error: "Give it a name." };
  await prisma.household.update({ where: { id: user.householdId }, data: { name: clean } });
  revalidatePath("/household");
  return {};
}

export async function regenerateInviteCode() {
  const user = await requireUser();
  if (user.role !== "OWNER") return { error: "Only the kitchen owner can rotate the code." };
  await prisma.household.update({
    where: { id: user.householdId },
    data: { inviteCode: makeInviteCode() },
  });
  revalidatePath("/household");
  return {};
}

/* ── Health profile ───────────────────────────────────────────── */

const HealthProfileSchema = z.object({
  sex: z.enum(["FEMALE", "MALE"]),
  birthYear: z.coerce.number().int().min(1920).max(new Date().getFullYear() - 10),
  heightCm: z.coerce.number().min(100).max(250),
  weightKg: z.coerce.number().min(30).max(300),
  activity: z.enum(["SEDENTARY", "LIGHT", "MODERATE", "ACTIVE", "VERY_ACTIVE"]),
  goal: z.enum(["LOSE", "MAINTAIN", "GAIN"]),
});

export type HealthProfileInput = z.input<typeof HealthProfileSchema>;

export async function saveHealthProfile(raw: HealthProfileInput) {
  const user = await requireUser();
  const parsed = HealthProfileSchema.safeParse(raw);
  if (!parsed.success) {
    return { error: parsed.error.errors[0]?.message ?? "Check the values" };
  }
  await prisma.healthProfile.upsert({
    where: { userId: user.id },
    update: parsed.data,
    create: { userId: user.id, ...parsed.data },
  });
  revalidatePath("/health");
  return {};
}

const WeightSchema = z.object({
  dateISO: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  weightKg: z.coerce.number().min(30).max(300),
  note: z.string().trim().max(120).default(""),
});

export async function logWeight(dateISO: string, weightKg: number, note = "") {
  const user = await requireUser();
  if (!(prisma as any).bodyMetric) {
    return {
      error:
        "Setup out of sync — stop the server, run `npx prisma generate` and `npm run db:migrate`, then restart.",
    };
  }
  const parsed = WeightSchema.safeParse({ dateISO, weightKg, note });
  if (!parsed.success) return { error: "Weight should be between 30 and 300 kg." };
  const date = new Date(`${parsed.data.dateISO}T00:00:00.000Z`);
  await prisma.bodyMetric.upsert({
    where: { userId_date: { userId: user.id, date } },
    update: { weightKg: parsed.data.weightKg, note: parsed.data.note },
    create: { userId: user.id, date, weightKg: parsed.data.weightKg, note: parsed.data.note },
  });
  // Latest weigh-in keeps the profile (and therefore targets) current.
  const latest = await prisma.bodyMetric.findFirst({
    where: { userId: user.id },
    orderBy: { date: "desc" },
  });
  if (latest) {
    await prisma.healthProfile.updateMany({
      where: { userId: user.id },
      data: { weightKg: latest.weightKg },
    });
  }
  revalidatePath("/health");
  return {};
}

export async function deleteWeight(id: string) {
  const user = await requireUser();
  await prisma.bodyMetric.deleteMany({ where: { id, userId: user.id } });
  revalidatePath("/health");
}

/* ── Food diary (per member) ──────────────────────────────────── */

const AdhocEntrySchema = z.object({
  dateISO: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  slot: z.enum(["BREAKFAST", "LUNCH", "DINNER", "SNACK"]),
  title: z.string().trim().min(1).max(120),
  calories: z.coerce.number().min(1).max(5000),
  protein: z.coerce.number().min(0).max(500).default(0),
  carbs: z.coerce.number().min(0).max(1000).default(0),
  fat: z.coerce.number().min(0).max(500).default(0),
  fiber: z.coerce.number().min(0).max(200).default(0),
  source: z.enum(["AI_TEXT", "AI_PHOTO", "MANUAL"]),
});

/** Log an ad-hoc food (AI-estimated or manual values). */
export async function addDiaryFood(raw: z.input<typeof AdhocEntrySchema>) {
  const user = await requireUser();
  const parsed = AdhocEntrySchema.safeParse(raw);
  if (!parsed.success) return { error: "Check the values — calories are required." };
  const b = parsed.data;
  await prisma.diaryEntry.create({
    data: {
      userId: user.id,
      date: new Date(`${b.dateISO}T00:00:00.000Z`),
      slot: b.slot,
      title: b.title,
      calories: b.calories,
      protein: b.protein,
      carbs: b.carbs,
      fat: b.fat,
      fiber: b.fiber,
      source: b.source,
    },
  });
  revalidatePath("/diary");
  revalidatePath("/health");
  return {};
}

/** Log servings of one of the household's recipes (nutrition snapshotted). */
export async function addDiaryRecipe(
  dateISO: string,
  slot: "BREAKFAST" | "LUNCH" | "DINNER" | "SNACK",
  recipeId: string,
  servings: number
) {
  const user = await requireUser();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateISO)) return { error: "Bad date" };
  const s = Math.max(0.25, Math.min(10, Number(servings) || 1));
  const recipe = await prisma.recipe.findFirst({
    where: { id: recipeId, householdId: user.householdId },
    include: { ingredients: { include: { ingredient: { include: { nutrition: true } } } } },
  });
  if (!recipe) return { error: "Recipe not found" };
  const { computeRecipeNutrition } = await import("./nutrition");
  const n = computeRecipeNutrition(recipe.ingredients, recipe.servings);
  await prisma.diaryEntry.create({
    data: {
      userId: user.id,
      date: new Date(`${dateISO}T00:00:00.000Z`),
      slot,
      recipeId: recipe.id,
      servings: s,
      title: recipe.title,
      calories: Math.round((n.perServing.calories ?? 0) * s),
      protein: Math.round((n.perServing.protein ?? 0) * s * 10) / 10,
      carbs: Math.round((n.perServing.carbs ?? 0) * s * 10) / 10,
      fat: Math.round((n.perServing.fat ?? 0) * s * 10) / 10,
      fiber: Math.round((n.perServing.fiber ?? 0) * s * 10) / 10,
      source: "RECIPE",
    },
  });
  revalidatePath("/diary");
  revalidatePath("/health");
  return {};
}

export async function deleteDiaryEntry(id: string) {
  const user = await requireUser();
  await prisma.diaryEntry.deleteMany({ where: { id, userId: user.id } });
  revalidatePath("/diary");
  revalidatePath("/health");
}

export async function setWaterGlasses(dateISO: string, glasses: number) {
  const user = await requireUser();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateISO)) return;
  const { clampGlasses } = await import("./diary");
  const g = clampGlasses(glasses);
  const date = new Date(`${dateISO}T00:00:00.000Z`);
  await prisma.waterLog.upsert({
    where: { userId_date: { userId: user.id, date } },
    update: { glasses: g },
    create: { userId: user.id, date, glasses: g },
  });
  revalidatePath("/diary");
}

export async function clearCoachHistory() {
  const user = await requireUser();
  await prisma.coachMessage.deleteMany({ where: { userId: user.id } });
  revalidatePath("/health");
}
