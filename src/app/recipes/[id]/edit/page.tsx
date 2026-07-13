import { notFound } from "next/navigation";
import RecipeForm from "@/components/RecipeForm";
import { requireUser } from "@/lib/auth";
import { getFacets, getPantryIngredients, getRecipe } from "@/lib/queries";

export const dynamic = "force-dynamic";
export const metadata = { title: "Edit recipe" };

export default async function EditRecipePage({ params }: { params: { id: string } }) {
  const user = await requireUser();
  const [recipe, facets, ingredients] = await Promise.all([
    getRecipe(user.householdId, params.id),
    getFacets(user.householdId),
    getPantryIngredients(user.householdId),
  ]);
  if (!recipe) notFound();

  return (
    <div className="pt-4 md:pt-8">
      <div className="mx-auto mb-8 max-w-3xl">
        <p className="eyebrow">Editing</p>
        <h1 className="mt-2 font-display text-4xl font-semibold tracking-tight md:text-5xl">
          {recipe.title}
        </h1>
      </div>
      <RecipeForm
        initial={{
          id: recipe.id,
          title: recipe.title,
          description: recipe.description,
          cuisine: recipe.cuisine,
          servings: recipe.servings,
          prepMin: recipe.prepMin,
          cookMin: recipe.cookMin,
          imageUrl: recipe.imageUrl,
          tags: recipe.tags.map((t) => t.tag.name),
          steps: recipe.steps.map((s) => s.text),
          ingredients: recipe.ingredients.map((l) => ({
            quantity: l.quantity,
            unit: l.unit,
            name: l.ingredient.name,
            note: l.note,
          })),
        }}
        allTags={facets.tags.map((t) => t.name)}
        allCuisines={facets.cuisines}
        allIngredients={ingredients.map((i) => i.name)}
      />
    </div>
  );
}
