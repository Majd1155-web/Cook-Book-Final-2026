import RecipeForm from "@/components/RecipeForm";
import { requireUser } from "@/lib/auth";
import { getFacets, getPantryIngredients } from "@/lib/queries";

export const dynamic = "force-dynamic";
export const metadata = { title: "New recipe" };

export default async function NewRecipePage() {
  const user = await requireUser();
  const [facets, ingredients] = await Promise.all([
    getFacets(user.householdId),
    getPantryIngredients(user.householdId),
  ]);

  return (
    <div className="pt-4 md:pt-8">
      <div className="mx-auto mb-8 max-w-3xl">
        <p className="eyebrow">A new page for the book</p>
        <h1 className="mt-2 font-display text-4xl font-semibold tracking-tight md:text-5xl">
          New recipe
        </h1>
      </div>
      <RecipeForm
        allTags={facets.tags.map((t) => t.name)}
        allCuisines={facets.cuisines}
        allIngredients={ingredients.map((i) => i.name)}
      />
    </div>
  );
}
