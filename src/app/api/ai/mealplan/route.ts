import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";
import { z } from "zod";
import {
  AI_NOT_CONFIGURED_MSG,
  aiConfigured,
  aiJson,
  sanitizeDraft,
  type AiRecipeDraft,
} from "@/lib/ai";
import { authOptions } from "@/lib/auth";
import { checkAiLimit, RATE_LIMIT_MSG } from "@/lib/ratelimit";
import { prisma } from "@/lib/db";
import { resolveIngredient } from "@/lib/fdc";
import { addDays, toISODate } from "@/lib/format";
import { computeTargets } from "@/lib/health";
import { computeRecipeNutrition } from "@/lib/nutrition";
import { normalizeUnit } from "@/lib/units";

export const runtime = "nodejs";
export const maxDuration = 60;

const BodySchema = z.object({
  days: z.coerce.number().int().min(5).max(21),
  slots: z.array(z.enum(["BREAKFAST", "LUNCH", "DINNER"])).min(1).max(3),
  notes: z.string().trim().max(300).default(""),
  respectTargets: z.boolean().default(true),
});

const SYSTEM = `You are the meal-planning chef of a household cookbook app. You design realistic multi-week plans that real people actually stick to.

Hard rules:
- PREFER the household's existing recipes (listed with their per-serving nutrition). Favorites deserve extra rotation.
- You may invent AT MOST 6 new recipes for the whole plan, and you SHOULD reuse each of them on multiple days (real households batch-cook). New recipes follow all recipe rules below.
- If daily targets are provided, the planned slots for each day should land near them (assume one serving per person per meal). Distribute: breakfast ≈ 25%, lunch ≈ 35%, dinner ≈ 40% of daily calories when all three slots are planned.
- Variety across the week; repeat a dinner at most twice per week; weekends can carry the more ambitious cooking.
- New-recipe rules: metric-first quantities (g/ml); allowed units ONLY: g, kg, ml, l, tsp, tbsp, cup, oz, lb, piece, clove, slice, can, bunch, sprig, pinch; plain generic ingredient names; complete, cookable steps with temperatures (°C) and timing cues.
Respond with JSON only.`;

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  const su = session?.user as any;
  if (!su?.id || !su?.householdId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const rate = checkAiLimit(su.id, "mealplan");
  if (!rate.ok) {
    return NextResponse.json({ error: RATE_LIMIT_MSG }, { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } });
  }
  if (!aiConfigured()) return NextResponse.json({ error: AI_NOT_CONFIGURED_MSG }, { status: 503 });

  const parsed = BodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  const b = parsed.data;
  const t0 = Date.now();

  // ── grounded context ──
  const [recipes, profile, memberCount] = await Promise.all([
    prisma.recipe.findMany({
      where: { householdId: su.householdId },
      include: {
        ingredients: { include: { ingredient: { include: { nutrition: true } } } },
        tags: { include: { tag: true } },
      },
      orderBy: [{ isFavorite: "desc" }, { updatedAt: "desc" }],
      take: 40,
    }),
    prisma.healthProfile.findUnique({ where: { userId: su.id } }),
    prisma.user.count({ where: { householdId: su.householdId } }),
  ]);

  const book = recipes.map((r) => {
    const n = computeRecipeNutrition(r.ingredients, r.servings);
    return {
      id: r.id,
      title: r.title,
      favorite: r.isFavorite,
      tags: r.tags.map((t) => t.tag.name),
      perServing: {
        kcal: Math.round(n.perServing.calories ?? 0),
        proteinG: Math.round(n.perServing.protein ?? 0),
      },
    };
  });

  const targets = b.respectTargets && profile ? computeTargets(profile) : null;
  const start = new Date(`${toISODate(new Date())}T00:00:00.000Z`);
  const startTomorrow = addDays(start, 1);

  const user = `Design a ${b.days}-day meal plan starting tomorrow.
Slots to plan each day: ${b.slots.join(", ")}.
Household size: ${Math.max(1, memberCount)} people.
${targets ? `Daily targets per person: ${targets.calories} kcal, ${targets.proteinG} g protein, ${targets.fiberG} g fiber.` : "No calorie targets — just balanced, varied home cooking."}
${b.notes ? `Notes from the cook: ${b.notes}` : ""}

THE HOUSEHOLD'S BOOK (prefer these; use exact ids):
${JSON.stringify(book, null, 1)}

JSON schema:
{"newRecipes": [{"title": string, "description": string, "cuisine": string, "servings": number, "prepMin": number, "cookMin": number, "tags": string[], "ingredients": [{"quantity": number, "unit": string, "name": string, "note": string}], "steps": string[]}],
 "plan": [{"day": number (0-based), "slot": "BREAKFAST"|"LUNCH"|"DINNER", "use": "book"|"new", "recipeId": string (when use=book), "newIndex": number (when use=new)}]}`;

  try {
    const raw = await aiJson<any>({ system: SYSTEM, user, temperature: 0.7, maxTokens: 16384 });

    // ── validate + create the (max 6) new recipes ──
    const drafts: AiRecipeDraft[] = (Array.isArray(raw?.newRecipes) ? raw.newRecipes : [])
      .map(sanitizeDraft)
      .filter((d: AiRecipeDraft | null): d is AiRecipeDraft => d !== null)
      .slice(0, 6);

    const newIds: string[] = [];
    const pendingIngredients = new Set<string>();
    for (const draft of drafts) {
      const ingredientIds: string[] = [];
      for (const line of draft.ingredients) {
        const ing = await prisma.ingredient.upsert({
          where: { name: line.name },
          update: {},
          create: { name: line.name },
        });
        ingredientIds.push(ing.id);
        if (ing.matchStatus === "PENDING") pendingIngredients.add(ing.id);
      }
      const created = await prisma.recipe.create({
        data: {
          householdId: su.householdId,
          createdById: su.id,
          title: draft.title,
          description: draft.description,
          cuisine: draft.cuisine,
          servings: draft.servings,
          prepMin: draft.prepMin,
          cookMin: draft.cookMin,
          steps: { create: draft.steps.map((text, i) => ({ order: i, text })) },
          ingredients: {
            create: draft.ingredients.map((line, i) => ({
              ingredientId: ingredientIds[i],
              quantity: line.quantity,
              unit: normalizeUnit(line.unit),
              note: line.note ?? "",
              order: i,
            })),
          },
        },
      });
      const tag = await prisma.tag.upsert({
        where: { householdId_name: { householdId: su.householdId, name: "ai plan" } },
        update: {},
        create: { householdId: su.householdId, name: "ai plan" },
      });
      await prisma.recipeTag.create({ data: { recipeId: created.id, tagId: tag.id } });
      newIds.push(created.id);
    }

    // ── build entries (never overwrite what's already planned) ──
    const bookIds = new Set(recipes.map((r) => r.id));
    const rangeEnd = addDays(startTomorrow, b.days - 1);
    const existing = await prisma.mealPlanEntry.findMany({
      where: { householdId: su.householdId, date: { gte: startTomorrow, lte: rangeEnd } },
      select: { date: true, slot: true },
    });
    const taken = new Set(existing.map((e) => `${toISODate(e.date)}|${e.slot}`));

    const slotSet = new Set(b.slots);
    let createdCount = 0;
    let skipped = 0;
    const rows: { householdId: string; date: Date; slot: any; recipeId: string; servings: number }[] = [];

    for (const item of Array.isArray(raw?.plan) ? raw.plan : []) {
      const day = Number(item?.day);
      const slot = item?.slot;
      if (!Number.isInteger(day) || day < 0 || day >= b.days || !slotSet.has(slot)) continue;
      const recipeId =
        item?.use === "new"
          ? newIds[Number(item?.newIndex)] ?? null
          : bookIds.has(item?.recipeId)
            ? item.recipeId
            : null;
      if (!recipeId) continue;
      const date = addDays(startTomorrow, day);
      const key = `${toISODate(date)}|${slot}`;
      if (taken.has(key)) {
        skipped++;
        continue;
      }
      taken.add(key);
      rows.push({
        householdId: su.householdId,
        date,
        slot,
        recipeId,
        servings: Math.max(1, memberCount),
      });
    }
    if (rows.length) {
      await prisma.mealPlanEntry.createMany({ data: rows });
      createdCount = rows.length;
    }

    // ── USDA-match new ingredients within the remaining time budget ──
    let unmatched = 0;
    for (const id of Array.from(pendingIngredients)) {
      if (Date.now() - t0 > 40000) {
        unmatched++;
        continue;
      }
      await resolveIngredient(id).catch(() => {});
    }

    return NextResponse.json({
      ok: true,
      entriesCreated: createdCount,
      skippedOccupied: skipped,
      newRecipes: drafts.map((d) => d.title),
      note:
        unmatched > 0
          ? `${unmatched} new ingredient${unmatched === 1 ? "" : "s"} still need USDA matching — open the new recipes to finish it.`
          : null,
    });
  } catch (e) {
    console.error("AI meal plan failed:", e);
    return NextResponse.json(
      { error: "The planner hit a snag — try again, or plan fewer days at once." },
      { status: 502 }
    );
  }
}
