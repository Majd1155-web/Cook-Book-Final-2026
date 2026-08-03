import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";
import { z } from "zod";
import { AI_NOT_CONFIGURED_MSG, aiConfigured, aiText } from "@/lib/ai";
import { authOptions } from "@/lib/auth";
import { checkAiLimit, RATE_LIMIT_MSG } from "@/lib/ratelimit";
import { prisma } from "@/lib/db";
import { toISODate, weekStart } from "@/lib/format";
import { computeTargets, HEALTH_DISCLAIMER } from "@/lib/health";
import { getProgressStats, getWeekNutrition } from "@/lib/queries";

export const runtime = "nodejs";
export const maxDuration = 60;

const BodySchema = z.object({ message: z.string().trim().min(1).max(2000) });

const SYSTEM = `You are the in-app nutrition coach of a household cookbook app. You speak like a warm, practical registered dietitian.

Grounding rules:
- Base advice on established, published guidance: Dietary Reference Intakes (IOM/NASEM), Dietary Guidelines for Americans, WHO guidelines, ISSN position stands. Name the source when you cite a number.
- The user's targets (provided below) come from the Mifflin–St Jeor equation and those same guidelines — be consistent with them.
- Use the user's real data (profile, this week's planned meals, cooking history) — reference specific meals and numbers when useful.
- Be concrete and food-first: suggest adjustments to their actual planned meals and recipes, not abstract rules.
- You are NOT a doctor. No diagnoses, no supplement megadosing, no advice for medical conditions, pregnancy, or eating disorders — for those, recommend a professional warmly and clearly.
- If asked something outside nutrition/cooking/health, gently steer back.
- Keep replies short: 2–4 short paragraphs max, plain text (no markdown headers). Warm, specific, zero fluff.`;

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  const su = session?.user as any;
  if (!su?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const rate = checkAiLimit(su.id, "coach");
  if (!rate.ok) {
    return NextResponse.json({ error: RATE_LIMIT_MSG }, { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } });
  }
  if (!aiConfigured()) return NextResponse.json({ error: AI_NOT_CONFIGURED_MSG }, { status: 503 });

  const parsed = BodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Say something first." }, { status: 400 });
  const message = parsed.data.message;

  // Gather grounded context — all scoped to this user / household.
  const [profile, history, recentLogs] = await Promise.all([
    prisma.healthProfile.findUnique({ where: { userId: su.id } }),
    prisma.coachMessage.findMany({
      where: { userId: su.id },
      orderBy: { createdAt: "desc" },
      take: 12,
    }),
    prisma.cookLog.findMany({
      where: { userId: su.id },
      orderBy: { cookedAt: "desc" },
      take: 5,
      include: { recipe: { select: { title: true } } },
    }),
  ]);

  const monday = weekStart(new Date());
  const [week, progress] = await Promise.all([
    getWeekNutrition(su.householdId, monday),
    getProgressStats(su.id, su.householdId),
  ]);
  const targets = profile ? computeTargets(profile) : null;

  const context = {
    today: toISODate(new Date()),
    profile: profile
      ? {
          sex: profile.sex,
          age: targets?.age,
          heightCm: profile.heightCm,
          weightKg: profile.weightKg,
          activity: profile.activity,
          goal: profile.goal,
        }
      : "not set up yet — if relevant, suggest filling the health profile",
    dailyTargets: targets
      ? {
          calories: targets.calories,
          proteinG: targets.proteinG,
          fatG: targets.fatG,
          carbsG: targets.carbsG,
          fiberG: targets.fiberG,
          sodiumMgMax: targets.sodiumMgMax,
          sugarGMax: targets.sugarGMax,
        }
      : null,
    plannedWeek: week
      .filter((d) => d.meals > 0)
      .map((d) => ({
        date: d.dateISO,
        meals: d.meals,
        kcal: Math.round(d.calories),
        proteinG: Math.round(d.protein),
        fiberG: Math.round(d.fiber),
      })),
    recentlyCooked: recentLogs.map((l) => ({ title: l.recipe.title, rating: l.rating })),
    progress: {
      weightLog30d: progress.metrics.slice(-8).map((m) => ({ date: m.dateISO, kg: m.weightKg })),
      weightDelta30dKg: progress.delta30d,
      cookingStreakDays: progress.cookingStreak,
      planAdherence7d: Math.round(progress.adherence7d * 100) + "%",
    },
  };

  const transcript = history
    .reverse()
    .map((m) => `${m.role === "user" ? "USER" : "COACH"}: ${m.content}`)
    .join("\n");

  const user = `USER DATA (JSON):
${JSON.stringify(context, null, 1)}

RECENT CONVERSATION:
${transcript || "(first message)"}

USER: ${message}`;

  try {
    const reply = await aiText({ system: SYSTEM, user, temperature: 0.6, maxTokens: 4096 });
    await prisma.coachMessage.createMany({
      data: [
        { userId: su.id, role: "user", content: message },
        { userId: su.id, role: "assistant", content: reply },
      ],
    });
    return NextResponse.json({ reply, disclaimer: HEALTH_DISCLAIMER });
  } catch (e) {
    console.error("Coach failed:", e);
    return NextResponse.json({ error: "The coach is away from the desk — try again shortly." }, { status: 502 });
  }
}
