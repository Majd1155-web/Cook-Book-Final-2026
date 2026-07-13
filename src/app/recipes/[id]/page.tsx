import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import AutoRefresh from "@/components/AutoRefresh";
import Comments from "@/components/Comments";
import CookJournal from "@/components/CookJournal";
import DeleteRecipeButton from "@/components/DeleteRecipeButton";
import FavoriteButton from "@/components/FavoriteButton";
import FixMatchSection, { type FlaggedIngredient } from "@/components/FixMatch";
import { IconClock, IconFlame, IconPencil, IconUsers } from "@/components/Icons";
import RecipeCard from "@/components/RecipeCard";
import RecipeKitchen, { type LineData } from "@/components/RecipeKitchen";
import StepList from "@/components/StepList";
import { requireUser } from "@/lib/auth";
import { formatMinutes, timeAgo } from "@/lib/format";
import { computeRecipeNutrition } from "@/lib/nutrition";
import { getRecipe, getRelatedRecipes } from "@/lib/queries";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: { id: string } }): Promise<Metadata> {
  const recipe = await getRecipe(params.id).catch(() => null);
  return { title: recipe?.title ?? "Recipe" };
}

export default async function RecipePage({
  params,
  searchParams,
}: {
  params: { id: string };
  searchParams: { cooked?: string };
}) {
  const user = await requireUser();
  const recipe = await getRecipe(params.id);
  if (!recipe) notFound();

  const nutrition = computeRecipeNutrition(recipe.ingredients, recipe.servings);
  const related = await getRelatedRecipes(recipe.id);

  const actionableKinds = new Set(["unmatched", "low-confidence", "no-conversion"]);
  const flaggedIds = new Set(
    nutrition.warnings.filter((w) => actionableKinds.has(w.kind)).map((w) => w.ingredientId)
  );

  const lines: LineData[] = recipe.ingredients.map((l) => ({
    id: l.id,
    quantity: l.quantity,
    unit: l.unit,
    name: l.ingredient.name,
    note: l.note,
    flagged: flaggedIds.has(l.ingredientId),
  }));

  const fixItems: FlaggedIngredient[] = [];
  for (const w of nutrition.warnings) {
    if (!actionableKinds.has(w.kind)) continue;
    if (fixItems.some((f) => f.ingredientId === w.ingredientId)) continue;
    fixItems.push({ ingredientId: w.ingredientId, name: w.ingredientName, message: w.message });
  }

  const total = recipe.prepMin + recipe.cookMin;
  const kcal = nutrition.perServing.calories;

  return (
    <article className="space-y-12 pt-4 md:pt-10">
      <AutoRefresh intervalMs={45000} />

      {/* ── magazine-spread hero ── */}
      <header className="grid items-center gap-8 md:grid-cols-[1.05fr_1fr] md:gap-12">
        <div className="rise">
          <p className="eyebrow">
            {recipe.cuisine || "House recipe"} · added by {recipe.createdBy.name}
          </p>
          <h1 className="mt-3 font-display text-4xl font-semibold leading-[1.06] tracking-tight md:text-6xl">
            {recipe.title}
          </h1>
          {recipe.description && (
            <p className="mt-5 max-w-xl font-display text-lg italic leading-relaxed text-ink-soft">
              {recipe.description}
            </p>
          )}

          <dl className="mt-7 flex flex-wrap gap-x-7 gap-y-3">
            <Meta icon={<IconClock size={15} />} label="Prep" value={formatMinutes(recipe.prepMin)} />
            <Meta icon={<IconFlame size={15} />} label="Cook" value={formatMinutes(recipe.cookMin)} />
            <Meta icon={<IconClock size={15} />} label="Total" value={formatMinutes(total)} />
            <Meta icon={<IconUsers size={15} />} label="Serves" value={String(recipe.servings)} />
            {kcal != null && (
              <Meta icon={<IconFlame size={15} />} label="Per serving" value={`${Math.round(kcal)} kcal`} />
            )}
          </dl>

          {recipe.tags.length > 0 && (
            <div className="mt-5 flex flex-wrap gap-2">
              {recipe.tags.map(({ tag }) => (
                <Link key={tag.id} href={`/recipes?tag=${encodeURIComponent(tag.name)}`} className="chip transition-colors hover:bg-olive hover:text-cream">
                  {tag.name}
                </Link>
              ))}
            </div>
          )}

          <div className="mt-7 flex items-center gap-2">
            <Link href={`/recipes/${recipe.id}/cook`} className="btn-primary">
              <IconFlame size={16} /> Start cooking
            </Link>
            <FavoriteButton
              recipeId={recipe.id}
              isFavorite={recipe.isFavorite}
              size={20}
              className="border border-line"
            />
            <Link href={`/recipes/${recipe.id}/edit`} className="btn-ghost">
              <IconPencil size={15} /> Edit
            </Link>
            <DeleteRecipeButton recipeId={recipe.id} title={recipe.title} />
          </div>
        </div>

        <div className="rise relative" style={{ animationDelay: "120ms" }}>
          <div className="relative aspect-[4/3] overflow-hidden rounded-soft shadow-warm-lg md:rotate-[0.6deg] md:aspect-[5/4]">
            {recipe.imageUrl ? (
              <Image
                src={recipe.imageUrl}
                alt={recipe.title}
                fill
                priority
                sizes="(max-width: 768px) 100vw, 50vw"
                className="object-cover"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-terracotta-soft via-paper-deep to-olive-wash">
                <span className="font-display text-9xl italic text-terracotta/40">
                  {recipe.title.slice(0, 1).toUpperCase()}
                </span>
              </div>
            )}
          </div>
          <p className="mt-3 text-right text-xs text-ink-faint">
            {recipe.updatedBy && recipe.updatedById !== recipe.createdById
              ? `Last edited by ${recipe.updatedBy.name}, ${timeAgo(recipe.updatedAt)}`
              : `Added ${timeAgo(recipe.createdAt)}`}
          </p>
        </div>
      </header>

      <div className="rule" />

      {/* ── kitchen spread: ingredients | method ── */}
      <div className="grid gap-12 lg:grid-cols-[400px_1fr] lg:gap-16">
        <aside className="space-y-6 lg:sticky lg:top-24 lg:self-start">
          <RecipeKitchen
            baseServings={recipe.servings}
            lines={lines}
            nutrition={{
              perServing: nutrition.perServing,
              coverage: nutrition.coverage,
              includedLines: nutrition.includedLines,
              totalLines: nutrition.totalLines,
            }}
          />
        </aside>

        <div className="min-w-0 space-y-10">
          <section>
            <h2 className="mb-5 font-display text-2xl font-semibold tracking-tight">Method</h2>
            <StepList steps={recipe.steps.map((s) => ({ id: s.id, text: s.text }))} />
          </section>

          <FixMatchSection items={fixItems} recipeId={recipe.id} />

          <CookJournal
            recipeId={recipe.id}
            currentUserId={user.id}
            autoOpen={searchParams.cooked === "1"}
            logs={recipe.cookLogs.map((l) => ({
              id: l.id,
              rating: l.rating,
              note: l.note,
              photoUrl: l.photoUrl,
              cookedAt: l.cookedAt.toISOString(),
              user: l.user,
            }))}
          />

          <Comments
            recipeId={recipe.id}
            currentUserId={user.id}
            comments={recipe.comments.map((c) => ({
              id: c.id,
              body: c.body,
              createdAt: c.createdAt.toISOString(),
              user: c.user,
            }))}
          />
        </div>
      </div>

      {/* mobile sticky cook bar */}
      <div className="fixed inset-x-0 bottom-[calc(4.1rem+env(safe-area-inset-bottom))] z-30 px-4 md:hidden">
        <Link
          href={`/recipes/${recipe.id}/cook`}
          className="btn-primary w-full !py-3.5 !text-base shadow-warm-lg"
        >
          <IconFlame size={18} /> Start cooking
        </Link>
      </div>

      {/* ── related ── */}
      {related.length > 0 && (
        <section>
          <div className="rule" />
          <h2 className="mb-5 font-display text-2xl font-semibold tracking-tight">
            If you liked this…
          </h2>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {related.map((r, i) => (
              <RecipeCard key={r.id} recipe={r} index={i} />
            ))}
          </div>
        </section>
      )}
    </article>
  );
}

function Meta({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-terracotta">{icon}</span>
      <div>
        <dt className="text-[10px] uppercase tracking-[0.14em] text-ink-faint">{label}</dt>
        <dd className="text-sm font-semibold">{value}</dd>
      </div>
    </div>
  );
}
