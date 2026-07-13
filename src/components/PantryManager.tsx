"use client";

import { useMemo, useOptimistic, useState, useTransition } from "react";
import { addPantryIngredient, clearPantry, setOnHand } from "@/lib/actions";
import { IconPlus, IconSearch, IconX } from "./Icons";

export interface PantryIngredient {
  id: string;
  name: string;
  onHand: boolean;
}

export default function PantryManager({ ingredients }: { ingredients: PantryIngredient[] }) {
  const [query, setQuery] = useState("");
  const [newName, setNewName] = useState("");
  const [, startTransition] = useTransition();
  const [optimistic, applyOptimistic] = useOptimistic(
    ingredients,
    (state, update: { id: string; onHand: boolean } | { clear: true }) => {
      if ("clear" in update) return state.map((i) => ({ ...i, onHand: false }));
      return state.map((i) => (i.id === update.id ? { ...i, onHand: update.onHand } : i));
    }
  );

  const filtered = useMemo(() => {
    const q = query.toLowerCase().trim();
    return q ? optimistic.filter((i) => i.name.includes(q)) : optimistic;
  }, [optimistic, query]);

  const onHandCount = optimistic.filter((i) => i.onHand).length;

  return (
    <div data-tour="pantry-manager" className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const name = newName.trim();
            if (!name) return;
            setNewName("");
            startTransition(() => addPantryIngredient(name));
          }}
        >
          <input
            className="input !w-56 !py-2"
            placeholder="Add what's on hand…"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
          />
          <button className="btn-primary !px-4 !py-2" type="submit" disabled={!newName.trim()}>
            <IconPlus size={15} />
          </button>
        </form>

        <div className="relative">
          <IconSearch size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint" />
          <input
            className="input !w-44 !py-2 !pl-9 !text-sm"
            placeholder="Filter"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>

        <p className="text-sm text-ink-soft">
          <strong className="text-terracotta">{onHandCount}</strong> on hand
        </p>

        {onHandCount > 0 && (
          <button
            className="flex items-center gap-1 text-sm text-ink-faint transition-colors hover:text-terracotta"
            onClick={() =>
              startTransition(async () => {
                applyOptimistic({ clear: true });
                await clearPantry();
              })
            }
          >
            <IconX size={13} /> Clear all
          </button>
        )}
      </div>

      {filtered.length === 0 ? (
        <p className="py-8 text-sm text-ink-faint">
          {optimistic.length === 0
            ? "No ingredients yet — they'll appear here as you add recipes, or add them above."
            : "Nothing matches that filter."}
        </p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {filtered.map((ing) => (
            <button
              key={ing.id}
              onClick={() =>
                startTransition(async () => {
                  applyOptimistic({ id: ing.id, onHand: !ing.onHand });
                  await setOnHand(ing.id, !ing.onHand);
                })
              }
              className={`rounded-full border px-3.5 py-1.5 text-sm font-medium capitalize transition-all duration-200 active:scale-95 ${
                ing.onHand
                  ? "border-olive bg-olive text-cream shadow-warm"
                  : "border-line bg-cream text-ink-soft hover:border-olive hover:text-olive-deep"
              }`}
            >
              {ing.name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
