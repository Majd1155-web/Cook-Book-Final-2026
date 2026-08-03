import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";
import { AI_NOT_CONFIGURED_MSG, aiConfigured, aiJson, sanitizeDraft } from "@/lib/ai";
import { authOptions } from "@/lib/auth";
import { checkAiLimit, RATE_LIMIT_MSG } from "@/lib/ratelimit";

export const runtime = "nodejs";
export const maxDuration = 60;

const SYSTEM = `You extract recipes from photos: screenshots of recipe posts/captions, cookbook pages, handwritten cards, or a photo of a plated dish.
Rules:
- If the image contains recipe TEXT, extract it faithfully.
- If it's only a photo of a dish, reconstruct a realistic, cookable recipe for it and set "reconstructed": true.
- Quantities metric-first; allowed units ONLY: g, kg, ml, l, tsp, tbsp, cup, oz, lb, piece, clove, slice, can, bunch, sprig, pinch.
- Ingredient names plain and generic; prep details in "note".
- If there is no food at all, respond {"error": "no recipe found"}.
Respond with JSON only:
{"title": string, "description": string, "cuisine": string, "servings": number, "prepMin": number, "cookMin": number, "tags": string[], "ingredients": [{"quantity": number, "unit": string, "name": string, "note": string}], "steps": string[], "reconstructed": boolean}`;

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const rate = checkAiLimit((session.user as any).id ?? session.user.email ?? "anon", "photo");
  if (!rate.ok) {
    return NextResponse.json({ error: RATE_LIMIT_MSG }, { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } });
  }
  if (!aiConfigured()) return NextResponse.json({ error: AI_NOT_CONFIGURED_MSG }, { status: 503 });

  const body = await req.json().catch(() => null);
  const imageDataUrl: unknown = body?.imageDataUrl;
  if (
    typeof imageDataUrl !== "string" ||
    !imageDataUrl.startsWith("data:image/") ||
    imageDataUrl.length > 6_000_000
  ) {
    return NextResponse.json({ error: "Send a photo under ~4 MB." }, { status: 400 });
  }

  try {
    const raw = await aiJson<any>({
      system: SYSTEM,
      user: "Extract or reconstruct the recipe from this image.",
      imageDataUrl,
      temperature: 0.3,
    });
    if (raw?.error) {
      return NextResponse.json({ error: "No recipe visible in that image." }, { status: 422 });
    }
    const draft = sanitizeDraft(raw);
    if (!draft) return NextResponse.json({ error: "Couldn't read a usable recipe from that image." }, { status: 422 });
    if (raw?.reconstructed) {
      draft.description = [draft.description, "AI-reconstructed from a photo — check quantities before trusting the nutrition."]
        .filter(Boolean)
        .join(" ");
    }
    return NextResponse.json({ draft });
  } catch (e) {
    console.error("Photo import failed:", e);
    return NextResponse.json({ error: "Couldn't read that image — try a clearer shot." }, { status: 502 });
  }
}
