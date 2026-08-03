import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";
import { z } from "zod";
import { AI_NOT_CONFIGURED_MSG, aiConfigured, aiJson, sanitizeDraft, type AiRecipeDraft } from "@/lib/ai";
import { authOptions } from "@/lib/auth";
import { checkAiLimit, RATE_LIMIT_MSG } from "@/lib/ratelimit";

export const runtime = "nodejs";
export const maxDuration = 60;

const BodySchema = z.object({
  mealType: z.string().max(30),
  protein: z.string().max(60),
  carb: z.string().max(60),
  time: z.string().max(30),
  cuisine: z.string().max(60).default(""),
  notes: z.string().max(500).default(""),
  pantry: z.array(z.string().max(80)).max(120).default([]),
  avoidTitles: z.array(z.string().max(140)).max(12).default([]),
});

const SYSTEM = `You are the resident chef of a two-person household cookbook app.
You invent complete, realistic, genuinely cookable recipes. House style: seasonal, flavor-forward home cooking — never bland "AI food".

Hard rules:
- Quantities METRIC-FIRST: grams for solids ("g"), millilitres for liquids ("ml"). Only use "piece"/"clove"/"tsp"/"tbsp" where weighing is absurd (eggs, garlic, spices).
- Allowed units ONLY: g, kg, ml, l, tsp, tbsp, cup, oz, lb, piece, clove, slice, can, bunch, sprig, pinch.
- Ingredient names: plain and generic (e.g. "chicken thigh", "greek yogurt") — no brands, no quantities inside the name.
- Steps: clear, numbered-order strings, include temperatures (°C) and timing cues like "12 min" where relevant.
- estPerServing: your honest estimate (kcal, protein g, carbs g, fat g) — the app recalculates precisely from USDA data later.
- whyItFits: one warm sentence tying the dish to the user's answers.
Respond with JSON only, matching exactly the schema you are given.`;

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const rate = checkAiLimit((session.user as any).id ?? session.user.email ?? "anon", "suggest");
  if (!rate.ok) {
    return NextResponse.json({ error: RATE_LIMIT_MSG }, { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } });
  }
  if (!aiConfigured()) return NextResponse.json({ error: AI_NOT_CONFIGURED_MSG }, { status: 503 });

  const parsed = BodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  const b = parsed.data;

  const user = `Suggest exactly 3 different recipes for this brief:
- Meal: ${b.mealType}
- Protein preference: ${b.protein}
- Carb base: ${b.carb}
- Time budget: ${b.time}
${b.cuisine ? `- Cuisine mood: ${b.cuisine}` : ""}
${b.notes ? `- Notes from the cook: ${b.notes}` : ""}
${
  b.pantry.length
    ? `- Already on hand (favor these, but you may add others): ${b.pantry.join(", ")}`
    : ""
}
${b.avoidTitles.length ? `- Do NOT repeat these ideas: ${b.avoidTitles.join("; ")}` : ""}

The three suggestions must feel meaningfully different from each other (technique, vibe, or hero ingredient).

JSON schema:
{"suggestions": [{"title": string, "description": string (one enticing sentence), "cuisine": string, "servings": number, "prepMin": number, "cookMin": number, "tags": string[], "ingredients": [{"quantity": number, "unit": string, "name": string, "note": string}], "steps": string[], "estPerServing": {"calories": number, "protein": number, "carbs": number, "fat": number}, "whyItFits": string}]}`;

  try {
    const data = await aiJson<{ suggestions: unknown[] }>({ system: SYSTEM, user, temperature: 0.9 });
    const suggestions = (Array.isArray(data?.suggestions) ? data.suggestions : [])
      .map(sanitizeDraft)
      .filter((d): d is AiRecipeDraft => d !== null)
      .slice(0, 3);
    if (!suggestions.length) throw new Error("No valid suggestions came back");
    return NextResponse.json({ suggestions });
  } catch (e) {
    console.error("AI suggest failed:", e);
    return NextResponse.json(
      { error: e instanceof Error && e.message.includes("configured") ? e.message : "The chef is stumped — try again in a moment." },
      { status: 502 }
    );
  }
}
