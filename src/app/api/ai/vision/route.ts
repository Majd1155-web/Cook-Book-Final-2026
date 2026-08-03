import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";
import { AI_NOT_CONFIGURED_MSG, aiConfigured, aiJson } from "@/lib/ai";
import { authOptions } from "@/lib/auth";
import { checkAiLimit, RATE_LIMIT_MSG } from "@/lib/ratelimit";

export const runtime = "nodejs";
export const maxDuration = 60;

const SYSTEM = `You identify food ingredients in photos of fridges, pantries, counters, or groceries.
Rules:
- List DISTINCT ingredients you can actually see with reasonable confidence. Never guess at things hidden in opaque containers.
- Plain, generic, singular lowercase names ("greek yogurt", "red bell pepper", "cheddar"), no brands, no quantities.
- Skip non-food items and condiment packets. Max 30 items.
Respond with JSON only: {"ingredients": string[]}`;

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const rate = checkAiLimit((session.user as any).id ?? session.user.email ?? "anon", "vision");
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
    const data = await aiJson<{ ingredients: unknown[] }>({
      system: SYSTEM,
      user: "What food ingredients can you see in this photo?",
      imageDataUrl,
      temperature: 0.2,
    });
    const ingredients = (Array.isArray(data?.ingredients) ? data.ingredients : [])
      .filter((x): x is string => typeof x === "string" && !!x.trim())
      .map((x) => x.toLowerCase().trim().slice(0, 60))
      .slice(0, 30);
    return NextResponse.json({ ingredients });
  } catch (e) {
    console.error("AI vision failed:", e);
    return NextResponse.json({ error: "Couldn't read that photo — try a brighter, closer shot." }, { status: 502 });
  }
}
