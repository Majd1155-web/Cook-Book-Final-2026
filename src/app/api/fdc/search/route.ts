import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";
import { authOptions } from "@/lib/auth";
import { scoreMatch, searchFoods } from "@/lib/fdc";

export const runtime = "nodejs";

/** Search USDA FoodData Central — used by the "fix match" panel. */
export async function GET(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const q = new URL(req.url).searchParams.get("q")?.trim();
  if (!q) return NextResponse.json({ results: [] });

  try {
    const hits = await searchFoods(q, 8);
    return NextResponse.json({
      results: hits.map((h) => ({
        fdcId: h.fdcId,
        description: h.description,
        dataType: h.dataType,
        caloriesPer100g: h.nutrients.calories,
        proteinPer100g: h.nutrients.protein,
        score: scoreMatch(q, h.description),
      })),
    });
  } catch (e) {
    return NextResponse.json(
      { error: "USDA FoodData Central is unreachable right now — try again shortly." },
      { status: 502 }
    );
  }
}
