import CoachChat from "@/components/CoachChat";
import HealthProfileForm from "@/components/HealthProfileForm";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { dateLabel, weekStart } from "@/lib/format";
import {
  computeTargets,
  HEALTH_DISCLAIMER,
  HEALTH_REFERENCES,
  type Targets,
} from "@/lib/health";
import { getProgressStats, getWeekNutrition, type DayNutrition } from "@/lib/queries";
import WaterQuick from "@/components/WaterQuick";
import WeightTracker from "@/components/WeightTracker";
import WeeklyReportCard from "@/components/WeeklyReportCard";
import DeviceHealth from "@/components/DeviceHealth";
import Link from "next/link";
import { isMobileApp } from "@/lib/platform";
import { sumDiaryDay } from "@/lib/diary";
import { getDiaryDay } from "@/lib/queries";
import { toISODate } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata = { title: "Health" };

export default async function HealthPage() {
  const user = await requireUser();
  const monday = weekStart(new Date());

  const [profile, week, coachHistory, progress] = await Promise.all([
    prisma.healthProfile.findUnique({ where: { userId: user.id } }),
    getWeekNutrition(user.householdId, monday),
    prisma.coachMessage.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "asc" },
      take: 50,
    }),
    getProgressStats(user.id, user.householdId),
  ]);

  const todayISO = toISODate(new Date());
  const [diaryToday, latestReport, deviceToday] = await Promise.all([
    getDiaryDay(user.id, todayISO),
    prisma.weeklyReport.findFirst({ where: { userId: user.id }, orderBy: { weekStart: "desc" } }),
    isMobileApp()
      ? prisma.deviceMetric.findMany({
          where: { userId: user.id, date: new Date(`${todayISO}T00:00:00.000Z`) },
        })
      : Promise.resolve([]),
  ]);
  const diaryTotals = sumDiaryDay(diaryToday.entries);

  const targets = profile ? computeTargets(profile) : null;
  const plannedDays = week.filter((d) => d.meals > 0).length;

  return (
    <div className="space-y-10 pt-4 md:pt-8">
      <div>
        <p className="eyebrow">Eat well, from your own kitchen</p>
        <h1 className="mt-2 font-display text-4xl font-semibold tracking-tight md:text-5xl">
          Health
        </h1>
        <p className="mt-3 max-w-xl text-sm text-ink-soft">
          Science-based targets, your planned week measured against them, and a coach who has
          actually read your meal plan.
        </p>
      </div>

      {/* today at a glance: diary numbers + one-tap water */}
      <div className="card space-y-4 p-5">
        <div className="flex flex-wrap items-center gap-4">
          <div className="min-w-0 flex-1">
            <p className="eyebrow">Today's diary</p>
            <p className="mt-1 font-display text-2xl font-semibold tabular-nums">
              {Math.round(diaryTotals.calories)} kcal · {Math.round(diaryTotals.protein)} g protein
              <span className="ml-2 text-sm font-normal text-ink-faint">
                {diaryTotals.entries === 0
                  ? "nothing logged yet"
                  : `${diaryTotals.entries} entr${diaryTotals.entries === 1 ? "y" : "ies"}`}
              </span>
            </p>
          </div>
          <Link href="/diary" className="btn-primary shrink-0 !px-4 !py-2 !text-sm">
            Open diary →
          </Link>
        </div>
        <WaterQuick todayISO={todayISO} glasses={diaryToday.glasses} />
      </div>

      {/* profile + targets */}
      <section className="grid gap-6 lg:grid-cols-2">
        <div data-tour="health-profile">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-display text-2xl font-semibold tracking-tight">Your profile</h2>
            {profile && <HealthProfileForm initial={profile as any} />}
          </div>
          {!profile ? (
            <HealthProfileForm initial={null} />
          ) : (
            <TargetsCard targets={targets!} />
          )}
        </div>

        <div data-tour="health-week">
          <h2 className="mb-3 font-display text-2xl font-semibold tracking-tight">
            This week's plan
            <span className="ml-2 align-middle text-sm font-normal text-ink-faint">
              {plannedDays === 0 ? "nothing planned yet" : `${plannedDays} day${plannedDays === 1 ? "" : "s"} planned`}
            </span>
          </h2>
          <WeekBoard week={week} targets={targets} />
        </div>
      </section>

      {/* progress */}
      <section data-tour="health-progress">
        <h2 className="mb-3 font-display text-2xl font-semibold tracking-tight">Your progress</h2>
        <div className="grid gap-6 lg:grid-cols-[1fr_260px]">
          <WeightTracker
            entries={progress.metrics.map((m) => ({ id: m.id, dateISO: m.dateISO, weightKg: m.weightKg }))}
            delta30d={progress.delta30d}
          />
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-1">
            <div className="card p-5 text-center lg:text-left">
              <p className="font-display text-5xl font-semibold tracking-tight text-terracotta">
                {progress.cookingStreak}
              </p>
              <p className="mt-1 text-xs uppercase tracking-wider text-ink-soft">
                day cooking streak
              </p>
              <p className="mt-1 text-[11px] text-ink-faint">
                Days in a row someone in the kitchen logged a cook.
              </p>
            </div>
            <div className="card p-5 text-center lg:text-left">
              <p className="font-display text-5xl font-semibold tracking-tight text-olive-deep">
                {Math.round(progress.adherence7d * 100)}%
              </p>
              <p className="mt-1 text-xs uppercase tracking-wider text-ink-soft">
                plan adherence, 7 days
              </p>
              <p className="mt-1 text-[11px] text-ink-faint">
                Share of the last week with meals actually planned.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* weekly report */}
      <section data-tour="health-report">
        <h2 className="mb-3 font-display text-2xl font-semibold tracking-tight">The week in review</h2>
        <WeeklyReportCard
          initial={
            latestReport
              ? {
                  content: latestReport.content,
                  weekStartISO: latestReport.weekStart.toISOString().slice(0, 10),
                  stats: latestReport.stats as Record<string, unknown>,
                }
              : null
          }
        />
      </section>

      {isMobileApp() && (
        <section data-tour="device-health">
          <h2 className="mb-3 font-display text-2xl font-semibold tracking-tight">Device health</h2>
          <DeviceHealth
            todayMetrics={deviceToday.map((m) => ({ kind: m.kind as any, value: m.value, source: m.source }))}
          />
        </section>
      )}

      {/* coach */}
      <section data-tour="health-coach">
        <h2 className="mb-3 font-display text-2xl font-semibold tracking-tight">Ask the coach</h2>
        <CoachChat
          initialMessages={coachHistory.map((m) => ({ id: m.id, role: m.role, content: m.content }))}
          disclaimer={HEALTH_DISCLAIMER}
        />
      </section>

      <section className="text-[11px] leading-relaxed text-ink-faint">
        <p className="font-semibold uppercase tracking-wider">Where the numbers come from</p>
        <ul className="mt-1 space-y-0.5">
          {HEALTH_REFERENCES.map((r) => (
            <li key={r}>· {r}</li>
          ))}
        </ul>
        <p className="mt-2">{HEALTH_DISCLAIMER}</p>
      </section>
    </div>
  );
}

function TargetsCard({ targets }: { targets: Targets }) {
  const rows: [string, string][] = [
    ["Calories", `${targets.calories} kcal`],
    ["Protein", `${targets.proteinG} g`],
    ["Fat", `${targets.fatG} g`],
    ["Carbs", `${targets.carbsG} g`],
    ["Fiber", `${targets.fiberG} g`],
    ["Sodium", `< ${targets.sodiumMgMax} mg`],
    ["Free sugar", `< ${targets.sugarGMax} g`],
  ];
  return (
    <div className="card p-5">
      <div className="flex items-baseline gap-3">
        <span className="font-display text-5xl font-semibold tracking-tight text-terracotta">
          {targets.calories}
        </span>
        <span className="text-sm text-ink-soft">kcal / day for your goal</span>
      </div>
      <p className="mt-1 text-xs text-ink-faint">
        BMR {targets.bmr} kcal · maintenance {targets.tdee} kcal (Mifflin–St Jeor)
      </p>
      <div className="mt-4 grid grid-cols-3 gap-x-3 gap-y-2.5 border-t border-line-soft pt-4 sm:grid-cols-4">
        {rows.slice(1).map(([label, value]) => (
          <div key={label}>
            <p className="text-[14px] font-semibold tabular-nums">{value}</p>
            <p className="text-[10px] uppercase tracking-wider text-ink-faint">{label}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

function WeekBoard({ week, targets }: { week: DayNutrition[]; targets: Targets | null }) {
  const todayISO = new Date().toISOString().slice(0, 10);
  return (
    <div className="card space-y-3 p-5">
      {week.map((d) => {
        const kcalPct = targets ? Math.min(1.15, d.calories / targets.calories) : 0;
        const protPct = targets ? Math.min(1.15, d.protein / targets.proteinG) : 0;
        const over = targets ? d.calories > targets.calories * 1.05 : false;
        const isToday = d.dateISO === todayISO;
        return (
          <div key={d.dateISO} className={isToday ? "rounded-xl bg-terracotta-wash/40 p-2 -m-2" : ""}>
            <div className="flex items-baseline justify-between text-xs">
              <span className={`font-semibold ${isToday ? "text-terracotta-deep" : ""}`}>
                {dateLabel(new Date(`${d.dateISO}T00:00:00.000Z`))}
                {isToday && " · today"}
              </span>
              <span className="tabular-nums text-ink-soft">
                {d.meals === 0
                  ? "—"
                  : `${Math.round(d.calories)} kcal · ${Math.round(d.protein)} g protein`}
              </span>
            </div>
            {d.meals > 0 && targets && (
              <div className="mt-1.5 space-y-1">
                <div className="h-2 overflow-hidden rounded-full bg-paper-deep">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${over ? "bg-apricot" : "bg-terracotta"}`}
                    style={{ width: `${kcalPct * 100}%` }}
                    title={`${Math.round(kcalPct * 100)}% of calorie target`}
                  />
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-paper-deep">
                  <div
                    className="h-full rounded-full bg-olive transition-all duration-500"
                    style={{ width: `${protPct * 100}%` }}
                    title={`${Math.round(protPct * 100)}% of protein target`}
                  />
                </div>
              </div>
            )}
          </div>
        );
      })}
      <div className="flex gap-4 border-t border-line-soft pt-3 text-[10px] uppercase tracking-wider text-ink-faint">
        <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-terracotta" /> calories</span>
        <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-olive" /> protein</span>
        <span className="ml-auto normal-case tracking-normal">assumes one serving per planned meal</span>
      </div>
    </div>
  );
}
