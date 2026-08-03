import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { cardInclude } from "@/lib/queries";
import { toISODate } from "@/lib/format";
import RecipeCard from "@/components/RecipeCard";
import TourLauncher from "@/components/TourLauncher";
import { IconBasket, IconCalendar, IconCart, IconPlus, IconSparkle, IconUsers } from "@/components/Icons";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const user = await requireUser();
  const hh = user.householdId;
  const today = new Date(`${toISODate(new Date())}T00:00:00.000Z`);

  const [household, recent, favorites, todayPlan, recipeCount] = await Promise.all([
    prisma.household.findUnique({ where: { id: hh }, select: { name: true, users: { select: { id: true } } } }),
    prisma.recipe.findMany({ where: { householdId: hh }, include: cardInclude, orderBy: { createdAt: "desc" }, take: 6 }),
    prisma.recipe.findMany({
      where: { householdId: hh, isFavorite: true },
      include: cardInclude,
      orderBy: { updatedAt: "desc" },
      take: 3,
    }),
    prisma.mealPlanEntry.findMany({
      where: { householdId: hh, date: today },
      include: { recipe: { select: { id: true, title: true } } },
      orderBy: { slot: "asc" },
    }),
    prisma.recipe.count({ where: { householdId: hh } }),
  ]);

  const firstName = (user.name ?? "").split(" ")[0] || "you";
  const dateLine = new Date().toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  });

  return (
    <div className="space-y-14 pt-6 md:pt-12">
      {/* hero */}
      <section className="max-w-3xl">
        <p className="eyebrow">{dateLine}</p>
        <h1 className="mt-3 font-display text-5xl font-semibold leading-[1.05] tracking-tight md:text-7xl">
          What are we cooking, <span className="italic text-terracotta">{firstName}</span>?
        </h1>
        <p className="mt-5 max-w-xl text-[15px] leading-relaxed text-ink-soft">
          {recipeCount === 0
            ? "The book is empty and waiting. Add the first recipe and it becomes ours."
            : `${recipeCount} recipe${recipeCount === 1 ? "" : "s"} in ${household?.name ?? "the book"} — written ${(household?.users.length ?? 1) > 1 ? "together" : "by you"}, one dinner at a time.`}
        </p>
        <div data-tour="home-actions" className="mt-7 flex flex-wrap gap-3">
          <Link href="/ideas" className="btn-primary">
            <IconSparkle size={16} /> Ask the chef
          </Link>
          <Link href="/recipes/new" className="btn-ghost">
            <IconPlus size={16} /> Add a recipe
          </Link>
          <TourLauncher />
        </div>

        {/* quick links — the surfaces that aren't in the mobile tab bar */}
        <div className="no-scrollbar -mx-4 mt-5 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          <Link href="/shopping" className="flex shrink-0 items-center gap-1.5 rounded-full border border-line bg-cream px-3.5 py-2 text-xs font-semibold text-ink-soft transition-colors hover:border-terracotta hover:text-terracotta">
            <IconCart size={14} /> Shopping list
          </Link>
          <Link href="/pantry" className="flex shrink-0 items-center gap-1.5 rounded-full border border-line bg-cream px-3.5 py-2 text-xs font-semibold text-ink-soft transition-colors hover:border-terracotta hover:text-terracotta">
            <IconBasket size={14} /> Pantry
          </Link>
          <Link href="/household" className="flex shrink-0 items-center gap-1.5 rounded-full border border-line bg-cream px-3.5 py-2 text-xs font-semibold text-ink-soft transition-colors hover:border-terracotta hover:text-terracotta">
            <IconUsers size={14} /> Household
          </Link>
        </div>
      </section>

      {/* today's plan */}
      {todayPlan.length > 0 && (
        <section className="card flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:gap-6">
          <p className="eyebrow flex items-center gap-2 shrink-0">
            <IconCalendar size={14} /> On the table today
          </p>
          <div className="flex flex-wrap gap-2">
            {todayPlan.map((e) => (
              <Link key={e.id} href={`/recipes/${e.recipe.id}`} className="chip-terracotta hover:bg-terracotta-soft transition-colors">
                <span className="opacity-60">{e.slot.toLowerCase()}</span> {e.recipe.title}
              </Link>
            ))}
          </div>
          <Link href="/plan" className="ml-auto shrink-0 text-sm font-medium text-terracotta hover:underline">
            Full week →
          </Link>
        </section>
      )}

      {/* recent */}
      {recent.length > 0 && (
        <section>
          <div className="mb-5 flex items-baseline justify-between">
            <h2 className="font-display text-3xl font-semibold tracking-tight">Fresh off the press</h2>
            <Link href="/recipes" className="text-sm font-medium text-terracotta hover:underline">
              All recipes →
            </Link>
          </div>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {recent.map((r, i) => (
              <RecipeCard key={r.id} recipe={r} index={i} />
            ))}
          </div>
        </section>
      )}

      {/* favorites */}
      {favorites.length > 0 && (
        <section>
          <div className="mb-5 flex items-baseline justify-between">
            <h2 className="font-display text-3xl font-semibold tracking-tight">House favorites</h2>
            <Link href="/recipes?fav=1" className="text-sm font-medium text-terracotta hover:underline">
              All favorites →
            </Link>
          </div>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {favorites.map((r, i) => (
              <RecipeCard key={r.id} recipe={r} index={i} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
