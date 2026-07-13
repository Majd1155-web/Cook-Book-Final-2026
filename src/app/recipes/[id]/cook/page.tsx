import { notFound } from "next/navigation";
import CookMode from "@/components/CookMode";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";
export const metadata = { title: "Cook mode" };

export default async function CookPage({ params }: { params: { id: string } }) {
  const user = await requireUser();
  const recipe = await prisma.recipe.findFirst({
    where: { id: params.id, householdId: user.householdId },
    include: {
      steps: { orderBy: { order: "asc" } },
      ingredients: { orderBy: { order: "asc" }, include: { ingredient: { select: { name: true } } } },
    },
  });
  if (!recipe) notFound();

  return (
    <CookMode
      recipeId={recipe.id}
      title={recipe.title}
      baseServings={recipe.servings}
      steps={recipe.steps.map((s) => s.text)}
      lines={recipe.ingredients.map((l) => ({
        id: l.id,
        quantity: l.quantity,
        unit: l.unit,
        name: l.ingredient.name,
        note: l.note,
      }))}
    />
  );
}
