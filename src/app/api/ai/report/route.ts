import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";
import { AI_NOT_CONFIGURED_MSG, aiConfigured, aiText } from "@/lib/ai";
import { authOptions } from "@/lib/auth";
import { checkAiLimit, RATE_LIMIT_MSG } from "@/lib/ratelimit";
import { prisma } from "@/lib/db";
import { addDays, toISODate, weekStart } from "@/lib/format";
import { computeTargets, HEALTH_DISCLAIMER } from "@/lib/health";
import { getDiaryWeek, getProgressStats, getWeekNutrition } from "@/lib/queries";
import { buildWeekStats } from "@/lib/report";

export const runtime = "nodejs";
export const maxDuration = 60;

const SYSTEM = `You write the member's weekly nutrition report for a household cookbook app — the tone of a warm, sharp coach reviewing the week together.
Rules:
- Ground EVERY claim in the provided stats; never invent numbers.
- Structure: 1) how the week went vs targets, 2) one thing that worked, 3) two concrete, food-first suggestions for next week (reference their actual recipes/meals when given).
- If few days were logged, say so kindly and make logging itself the suggestion.
- Plain text, 130–190 words, no markdown headers, no bullet characters.
- You are not a doctor; no medical claims.`;

export async function POST() {
  const session = await getServerSession(authOptions);
  const su = session?.user as any;
  if (!su?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const rate = checkAiLimit(su.id, "report");
  if (!rate.ok) {
    return NextResponse.json({ error: RATE_LIMIT_MSG }, { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } });
  }
  if (!aiConfigured()) return NextResponse.json({ error: AI_NOT_CONFIGURED_MSG }, { status: 503 });

  // Report covers the trailing 7 days ending today (Mon-anchored week label).
  const monday = weekStart(new Date());
  const [profile, diary, progress, planned, recentLogs] = await Promise.all([
    prisma.healthProfile.findUnique({ where: { userId: su.id } }),
    getDiaryWeek(su.id, monday),
    getProgressStats(su.id, su.householdId),
    getWeekNutrition(su.householdId, monday),
    prisma.cookLog.count({
      where: { userId: su.id, cookedAt: { gte: monday } },
    }),
  ]);

  const targets = profile ? computeTargets(profile) : null;
  const weights = progress.metrics;
  const stats = buildWeekStats({
    days: diary.days,
    targets,
    weightStartKg: weights.length >= 2 ? weights[Math.max(0, weights.length - 8)].weightKg : null,
    weightEndKg: weights.length >= 2 ? weights[weights.length - 1].weightKg : null,
    waterGlasses: diary.waterGlasses,
    mealsCooked: recentLogs,
  });

  const user = `WEEK OF ${toISODate(monday)} – ${toISODate(addDays(monday, 6))}

STATS (computed from the member's real data):
${JSON.stringify(stats, null, 1)}

DAILY TARGETS: ${targets ? `${targets.calories} kcal, ${targets.proteinG} g protein` : "not set"}
PLANNED MEALS THIS WEEK (household): ${planned.filter((d) => d.meals > 0).map((d) => `${d.dateISO}: ${d.meals} meals ≈${Math.round(d.calories)} kcal`).join("; ") || "none planned"}
COOKING STREAK: ${progress.cookingStreak} days · PLAN ADHERENCE: ${Math.round(progress.adherence7d * 100)}%

Write the weekly report.`;

  try {
    const content = await aiText({ system: SYSTEM, user, temperature: 0.6, maxTokens: 2048 });
    const report = await prisma.weeklyReport.upsert({
      where: { userId_weekStart: { userId: su.id, weekStart: monday } },
      update: { content, stats: stats as object },
      create: { userId: su.id, weekStart: monday, content, stats: stats as object },
    });
    return NextResponse.json({
      report: { content: report.content, stats, weekStartISO: toISODate(monday) },
      disclaimer: HEALTH_DISCLAIMER,
    });
  } catch (e) {
    console.error("Weekly report failed:", e);
    return NextResponse.json({ error: "Report writing failed — try again shortly." }, { status: 502 });
  }
}
