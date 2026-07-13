import Link from "next/link";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth";
import { getFacets, getRecipes } from "@/lib/queries";
import Filters from "@/components/Filters";
import RecipeCard from "@/components/RecipeCard";
import { IconPlus } from "@/components/Icons";

export const dynamic = "force-dynamic";
export const metadata = { title: "Recipes" };

export default async function RecipesPage({
  searchParams,
}: {
  searchParams: { q?: string; tag?: string; cuisine?: string; maxTime?: string; fav?: string };
}) {
  const user = await requireUser();
  const [recipes, facets] = await Promise.all([
    getRecipes(user.householdId, {
      q: searchParams.q,
      tag: searchParams.tag,
      cuisine: searchParams.cuisine,
      maxTime: searchParams.maxTime ? Number(searchParams.maxTime) : undefined,
      fav: searchParams.fav === "1",
    }),
    getFacets(user.householdId),
  ]);

  return (
    <div className="space-y-8 pt-4 md:pt-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">The collection</p>
          <h1 className="mt-2 font-display text-4xl font-semibold tracking-tight md:text-5xl">
            Recipes
          </h1>
        </div>
        <Link href="/recipes/new" className="btn-primary">
          <IconPlus size={16} /> New recipe
        </Link>
      </div>

      <div data-tour="recipes-filters">
      <Suspense>
        <Filters
          tags={facets.tags
            .filter((t) => t._count.recipes > 0)
            .map((t) => ({ name: t.name, count: t._count.recipes }))}
          cuisines={facets.cuisines}
        />
      </Suspense>
      </div>

      {recipes.length === 0 ? (
        <div data-tour="recipes-grid" className="card flex flex-col items-center gap-4 px-6 py-20 text-center">
          <p className="font-display text-2xl italic text-ink-soft">Nothing on this page yet.</p>
          <p className="max-w-sm text-sm text-ink-faint">
            Try different filters — or write the recipe this search was hoping to find.
          </p>
          <Link href="/recipes/new" className="btn-primary mt-2">
            <IconPlus size={16} /> Add a recipe
          </Link>
        </div>
      ) : (
        <div data-tour="recipes-grid" className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {recipes.map((r, i) => (
            <RecipeCard key={r.id} recipe={r} index={i} />
          ))}
        </div>
      )}
    </div>
  );
}
