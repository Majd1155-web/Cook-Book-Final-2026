import DiaryDay from "@/components/DiaryDay";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { toISODate } from "@/lib/format";
import { computeTargets } from "@/lib/health";
import { getDiaryDay } from "@/lib/queries";

export const dynamic = "force-dynamic";
export const metadata = { title: "Diary" };

export default async function DiaryPage({ searchParams }: { searchParams: { d?: string } }) {
  const user = await requireUser();
  const todayISO = toISODate(new Date());
  const dateISO = /^\d{4}-\d{2}-\d{2}$/.test(searchParams.d ?? "") ? searchParams.d! : todayISO;

  const [day, profile, recipes] = await Promise.all([
    getDiaryDay(user.id, dateISO),
    prisma.healthProfile.findUnique({ where: { userId: user.id } }),
    prisma.recipe.findMany({
      where: { householdId: user.householdId },
      select: { id: true, title: true, servings: true },
      orderBy: [{ isFavorite: "desc" }, { title: "asc" }],
    }),
  ]);

  const targets = profile ? computeTargets(profile) : null;

  return (
    <div className="mx-auto max-w-2xl space-y-8 pt-4 md:pt-8" data-tour="diary-day">
      <div>
        <p className="eyebrow">What actually went on the plate</p>
        <h1 className="mt-2 font-display text-4xl font-semibold tracking-tight md:text-5xl">
          Food diary
        </h1>
        <p className="mt-3 text-sm text-ink-soft">
          Log from your book, describe a meal for an AI estimate, or photograph the plate.
          Private to you — the rings track your own targets.
        </p>
      </div>

      <DiaryDay
        dateISO={dateISO}
        todayISO={todayISO}
        entries={day.entries.map((e) => ({
          id: e.id,
          slot: e.slot as any,
          title: e.title,
          calories: e.calories,
          protein: e.protein,
          source: e.source,
          servings: e.servings,
        }))}
        glasses={day.glasses}
        targets={targets ? { calories: targets.calories, proteinG: targets.proteinG } : null}
        recipes={recipes}
      />
    </div>
  );
}
