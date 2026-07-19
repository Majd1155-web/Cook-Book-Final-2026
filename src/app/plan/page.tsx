import Link from "next/link";
import AutoRefresh from "@/components/AutoRefresh";
import { IconChevronLeft, IconChevronRight } from "@/components/Icons";
import AiPlanner from "@/components/AiPlanner";
import { AddEntry, PlanEntry, SendToShopping } from "@/components/PlanControls";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { addDays, dateLabel, dayLabel, toISODate, weekStart } from "@/lib/format";
import { getWeekPlan } from "@/lib/queries";

export const dynamic = "force-dynamic";
export const metadata = { title: "Meal plan" };

const SLOTS = ["BREAKFAST", "LUNCH", "DINNER"] as const;

export default async function PlanPage({ searchParams }: { searchParams: { week?: string } }) {
  const user = await requireUser();

  const monday = /^\d{4}-\d{2}-\d{2}$/.test(searchParams.week ?? "")
    ? weekStart(new Date(`${searchParams.week}T00:00:00.000Z`))
    : weekStart(new Date());
  const mondayISO = toISODate(monday);
  const todayISO = toISODate(new Date());

  const profile = await prisma.healthProfile.findUnique({ where: { userId: user.id } });
  const [entries, recipes] = await Promise.all([
    getWeekPlan(user.householdId, monday),
    prisma.recipe.findMany({
      where: { householdId: user.householdId },
      select: { id: true, title: true, servings: true },
      orderBy: { title: "asc" },
    }),
  ]);

  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const byDaySlot = new Map<string, typeof entries>();
  for (const e of entries) {
    const key = `${toISODate(e.date)}|${e.slot}`;
    byDaySlot.set(key, [...(byDaySlot.get(key) ?? []), e]);
  }

  return (
    <div className="space-y-8 pt-4 md:pt-8">
      <AutoRefresh />

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">The week ahead</p>
          <h1 className="mt-2 font-display text-4xl font-semibold tracking-tight md:text-5xl">
            Meal plan
          </h1>
        </div>
        <SendToShopping mondayISO={mondayISO} />
      </div>

      <AiPlanner hasProfile={!!profile} />

      {/* week navigation */}
      <div className="flex items-center gap-3">
        <Link
          href={`/plan?week=${toISODate(addDays(monday, -7))}`}
          className="btn-icon"
          title="Previous week"
        >
          <IconChevronLeft size={16} />
        </Link>
        <p className="font-display text-lg font-semibold">
          {dateLabel(monday)} – {dateLabel(addDays(monday, 6))}
        </p>
        <Link
          href={`/plan?week=${toISODate(addDays(monday, 7))}`}
          className="btn-icon"
          title="Next week"
        >
          <IconChevronRight size={16} />
        </Link>
        {mondayISO !== toISODate(weekStart(new Date())) && (
          <Link href="/plan" className="text-sm font-medium text-terracotta hover:underline">
            Back to this week
          </Link>
        )}
      </div>

      {/* board */}
      <div data-tour="plan-board" className="grid gap-4 md:grid-cols-2 xl:grid-cols-7 xl:gap-3">
        {days.map((day) => {
          const iso = toISODate(day);
          const isToday = iso === todayISO;
          return (
            <section
              key={iso}
              className={`rounded-soft border p-3 ${
                isToday
                  ? "border-terracotta/50 bg-terracotta-wash/40"
                  : "border-line-soft bg-cream/60"
              }`}
            >
              <h2 className="mb-3 flex items-baseline justify-between xl:block">
                <span className={`font-display text-lg font-semibold ${isToday ? "text-terracotta-deep" : ""}`}>
                  {dayLabel(day).slice(0, 3)}
                  {isToday && <span className="ml-1.5 align-middle text-[9px] font-bold uppercase tracking-wider">today</span>}
                </span>
                <span className="text-xs text-ink-faint">{dateLabel(day)}</span>
              </h2>
              <div className="space-y-2">
                {SLOTS.map((slot) => {
                  const cellEntries = byDaySlot.get(`${iso}|${slot}`) ?? [];
                  return (
                    <div key={slot} className="space-y-2">
                      {cellEntries.map((e) => (
                        <PlanEntry
                          key={e.id}
                          id={e.id}
                          recipeId={e.recipe.id}
                          title={e.recipe.title}
                          servings={e.servings}
                          slot={e.slot}
                        />
                      ))}
                      <AddEntry dateISO={iso} slot={slot} recipes={recipes} />
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>

      <p className="text-xs text-ink-faint">
        “Send week to shopping list” consolidates every planned recipe's ingredients — quantities
        scaled to planned servings, merged across recipes.
      </p>
    </div>
  );
}
