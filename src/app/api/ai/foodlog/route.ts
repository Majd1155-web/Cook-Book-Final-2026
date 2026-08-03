import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";
import { z } from "zod";
import { AI_NOT_CONFIGURED_MSG, aiConfigured, aiJson } from "@/lib/ai";
import { authOptions } from "@/lib/auth";
import { checkAiLimit, RATE_LIMIT_MSG } from "@/lib/ratelimit";
import { sanitizeFoodEstimate } from "@/lib/diary";

export const runtime = "nodejs";
export const maxDuration = 30;

const BodySchema = z.object({
  text: z.string().trim().max(400).optional(),
  imageDataUrl: z.string().startsWith("data:image/").max(6_000_000).optional(),
});

const SYSTEM = `You estimate nutrition for a single described or photographed meal/snack, like an experienced dietitian eyeballing a plate.
Rules:
- Estimate the WHOLE portion described/shown (not per 100 g).
- Be realistic and slightly conservative; typical home portions unless quantities are given.
- "title": a short human label ("2 fried eggs with toast and butter").
- "confidence": 0–1. Below 0.5 means the description/photo was vague — say so via the number, never pad the calories.
- If it clearly isn't food, respond {"error": "not food"}.
Respond with JSON only:
{"title": string, "calories": number, "protein": number, "carbs": number, "fat": number, "fiber": number, "confidence": number}`;

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const rate = checkAiLimit((session.user as any).id ?? session.user.email ?? "anon", "foodlog");
  if (!rate.ok) {
    return NextResponse.json({ error: RATE_LIMIT_MSG }, { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } });
  }
  if (!aiConfigured()) return NextResponse.json({ error: AI_NOT_CONFIGURED_MSG }, { status: 503 });

  const parsed = BodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success || (!parsed.data.text && !parsed.data.imageDataUrl)) {
    return NextResponse.json({ error: "Describe the food or attach a photo." }, { status: 400 });
  }

  try {
    const raw = await aiJson<any>({
      system: SYSTEM,
      user: parsed.data.text
        ? `Estimate this meal: ${parsed.data.text}`
        : "Estimate the meal in this photo.",
      imageDataUrl: parsed.data.imageDataUrl,
      temperature: 0.3,
    });
    if (raw?.error) return NextResponse.json({ error: "That doesn't look like food." }, { status: 422 });
    const estimate = sanitizeFoodEstimate(raw);
    if (!estimate) return NextResponse.json({ error: "Couldn't estimate that — add a bit more detail." }, { status: 422 });
    return NextResponse.json({ estimate });
  } catch (e) {
    console.error("Food log estimate failed:", e);
    return NextResponse.json({ error: "Estimation failed — try again in a moment." }, { status: 502 });
  }
}
