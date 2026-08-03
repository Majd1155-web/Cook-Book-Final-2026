"use client";

/** Client pieces of the meal-plan board: add/remove entries, send week to shopping. */
import Link from "next/link";
import { useState, useTransition } from "react";
import {
  addPlanEntry,
  generateShoppingFromWeek,
  removePlanEntry,
} from "@/lib/actions";
import { IconCart, IconPlus, IconX } from "./Icons";

export interface RecipeOption {
  id: string;
  title: string;
  servings: number;
}

export function AddEntry({
  dateISO,
  slot,
  recipes,
}: {
  dateISO: string;
  slot: "BREAKFAST" | "LUNCH" | "DINNER";
  recipes: RecipeOption[];
}) {
  const [open, setOpen] = useState(false);
  const [recipeId, setRecipeId] = useState("");
  const [servings, setServings] = useState<number | "">(2);
  const [pending, startTransition] = useTransition();

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="flex w-full items-center justify-center gap-1 rounded-xl border border-dashed border-line py-2 text-xs text-ink-faint transition-colors hover:border-terracotta hover:text-terracotta"
      >
        <IconPlus size={12} /> add
      </button>
    );
  }

  return (
    <div className="rise space-y-2 rounded-xl border border-line bg-cream p-2.5 shadow-warm">
      <select
        autoFocus
        className="input !px-2 !py-1.5 !text-xs"
        value={recipeId}
        onChange={(e) => {
          setRecipeId(e.target.value);
          const r = recipes.find((x) => x.id === e.target.value);
          if (r) setServings(r.servings);
        }}
      >
        <option value="">Choose a recipe…</option>
        {recipes.map((r) => (
          <option key={r.id} value={r.id}>
            {r.title}
          </option>
        ))}
      </select>
      <div className="flex items-center gap-2">
        <input
          type="number"
          min={1}
          max={32}
          className="input !w-16 !px-2 !py-1.5 !text-xs"
          value={servings}
          onChange={(e) => setServings(e.target.value === "" ? "" : Number(e.target.value))}
          title="Servings"
        />
        <span className="text-[10px] text-ink-faint">servings</span>
        <button
          className="btn-primary ml-auto !px-3 !py-1.5 !text-xs"
          disabled={!recipeId || servings === "" || pending}
          onClick={() =>
            startTransition(async () => {
              await addPlanEntry(dateISO, slot, recipeId, Number(servings) || 2);
              setOpen(false);
              setRecipeId("");
            })
          }
        >
          {pending ? "…" : "Add"}
        </button>
        <button className="btn-icon !h-7 !w-7 !border-0" onClick={() => setOpen(false)}>
          <IconX size={13} />
        </button>
      </div>
    </div>
  );
}

export function PlanEntry({
  id,
  recipeId,
  title,
  servings,
  slot,
}: {
  id: string;
  recipeId: string;
  title: string;
  servings: number;
  slot: string;
}) {
  const [pending, startTransition] = useTransition();
  return (
    <div
      className={`group relative rounded-xl border border-line-soft bg-cream p-2.5 shadow-warm transition-opacity ${
        pending ? "opacity-40" : ""
      }`}
    >
      <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-olive-deep">
        {slot.toLowerCase()}
      </p>
      <Link
        href={`/recipes/${recipeId}`}
        className="mt-0.5 block font-display text-[15px] font-semibold leading-snug transition-colors hover:text-terracotta"
      >
        {title}
      </Link>
      <p className="mt-1 text-[10px] text-ink-faint">{servings} servings</p>
      <button
        className="absolute -right-1.5 -top-1.5 hidden h-5 w-5 items-center justify-center rounded-full bg-ink/75 text-cream transition-transform hover:scale-110 group-hover:flex"
        title="Remove"
        onClick={() => startTransition(() => removePlanEntry(id))}
      >
        <IconX size={10} />
      </button>
    </div>
  );
}

export function SendToShopping({ mondayISO }: { mondayISO: string }) {
  const [pending, startTransition] = useTransition();
  const [added, setAdded] = useState<number | null>(null);

  return (
    <div data-tour="plan-shop" className="flex w-full flex-col items-stretch gap-3 sm:w-auto sm:flex-row sm:items-center">
      {added !== null && (
        <p className="rise text-sm text-olive-deep">
          {added === 0 ? (
            "Nothing planned this week yet."
          ) : (
            <>
              {added} item{added === 1 ? "" : "s"} added —{" "}
              <Link href="/shopping" className="font-semibold text-terracotta hover:underline">
                open the list →
              </Link>
            </>
          )}
        </p>
      )}
      <button
        className="btn-primary"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            const res = await generateShoppingFromWeek(mondayISO);
            setAdded(res.added);
          })
        }
      >
        <IconCart size={16} />
        {pending ? "Consolidating…" : "Send week to shopping list"}
      </button>
    </div>
  );
}
