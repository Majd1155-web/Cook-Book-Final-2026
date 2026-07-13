import Link from "next/link";
import AutoRefresh from "@/components/AutoRefresh";
import FridgeSnap from "@/components/FridgeSnap";
import { IconSparkle } from "@/components/Icons";
import PantryManager from "@/components/PantryManager";
import { requireUser } from "@/lib/auth";
import { formatMinutes } from "@/lib/format";
import { getPantryIngredients, getPantryMatches } from "@/lib/queries";

export const dynamic = "force-dynamic";
export const metadata = { title: "Pantry" };

export default async function PantryPage() {
  const user = await requireUser();
  const [ingredients, matches] = await Promise.all([
    getPantryIngredients(user.householdId),
    getPantryMatches(user.householdId),
  ]);

  return (
    <div className="space-y-10 pt-4 md:pt-8">
      <AutoRefresh />
      <div>
        <p className="eyebrow">What's in the kitchen</p>
        <h1 className="mt-2 font-display text-4xl font-semibold tracking-tight md:text-5xl">
          Pantry
        </h1>
        <p className="mt-3 max-w-xl text-sm text-ink-soft">
          Tap what you have on hand — the book suggests what you can cook tonight.
        </p>
      </div>

      <FridgeSnap />

      <PantryManager
        ingredients={ingredients.map((i) => ({ id: i.id, name: i.name, onHand: i.onHand }))}
      />

      <section data-tour="pantry-matches">
        <h2 className="mb-5 flex items-center gap-2 font-display text-3xl font-semibold tracking-tight">
          <IconSparkle size={24} className="text-terracotta" /> What can we make?
        </h2>

        {matches.length === 0 ? (
          <p className="card px-6 py-10 text-center text-sm text-ink-faint">
            Mark a few ingredients as on hand and suggestions will appear here.
          </p>
        ) : (
          <ul className="space-y-3">
            {matches.slice(0, 12).map(({ recipe, have, total, missing }, i) => (
              <li key={recipe.id} className="rise" style={{ animationDelay: `${Math.min(i, 8) * 50}ms` }}>
                <Link
                  href={`/recipes/${recipe.id}`}
                  className="card flex flex-col gap-3 p-5 transition-shadow hover:shadow-warm-lg sm:flex-row sm:items-center sm:gap-6"
                >
                  <div className="min-w-0 flex-1">
                    <h3 className="font-display text-xl font-semibold tracking-tight">
                      {recipe.title}
                    </h3>
                    <p className="mt-0.5 text-xs text-ink-faint">
                      {recipe.cuisine || "House recipe"} ·{" "}
                      {formatMinutes(recipe.prepMin + recipe.cookMin)}
                    </p>
                  </div>

                  <div className="w-full shrink-0 sm:w-56">
                    <div className="mb-1.5 flex justify-between text-xs">
                      <span className={have === total ? "font-semibold text-olive-deep" : "text-ink-soft"}>
                        {have === total ? "Everything on hand!" : `${have} of ${total} on hand`}
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-paper-deep">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${
                          have === total ? "bg-olive" : "bg-apricot"
                        }`}
                        style={{ width: `${(have / total) * 100}%` }}
                      />
                    </div>
                    {missing.length > 0 && (
                      <p className="mt-1.5 truncate text-[11px] text-ink-faint" title={missing.join(", ")}>
                        missing: {missing.join(", ")}
                      </p>
                    )}
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
