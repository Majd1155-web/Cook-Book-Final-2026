"use client";

import { useOptimistic, useState, useTransition } from "react";
import {
  addShoppingItem,
  clearCheckedItems,
  deleteShoppingItem,
  toggleShoppingItem,
} from "@/lib/actions";
import { trimNum } from "@/lib/format";
import { IconCheck, IconPlus, IconTrash } from "./Icons";

export interface ShoppingItemData {
  id: string;
  name: string;
  quantity: number | null;
  unit: string;
  checked: boolean;
}

type Update =
  | { kind: "toggle"; id: string; checked: boolean }
  | { kind: "delete"; id: string }
  | { kind: "clearChecked" };

export default function ShoppingList({ items }: { items: ShoppingItemData[] }) {
  const [name, setName] = useState("");
  const [pending, startTransition] = useTransition();
  const [optimistic, apply] = useOptimistic(items, (state, u: Update) => {
    switch (u.kind) {
      case "toggle":
        return state.map((i) => (i.id === u.id ? { ...i, checked: u.checked } : i));
      case "delete":
        return state.filter((i) => i.id !== u.id);
      case "clearChecked":
        return state.filter((i) => !i.checked);
    }
  });

  const open = optimistic.filter((i) => !i.checked);
  const done = optimistic.filter((i) => i.checked);

  function Row({ item }: { item: ShoppingItemData }) {
    return (
      <li
        className={`ing-row group flex items-center gap-3 py-2.5 ${item.checked ? "ing-done" : ""}`}
      >
        <button
          className="ing-box"
          aria-label={item.checked ? "Uncheck" : "Check off"}
          onClick={() =>
            startTransition(async () => {
              apply({ kind: "toggle", id: item.id, checked: !item.checked });
              await toggleShoppingItem(item.id, !item.checked);
            })
          }
        >
          {item.checked && <IconCheck size={14} className="ing-check text-cream" strokeWidth={3} />}
        </button>
        <span className="ing-text min-w-0 flex-1 text-[15px] capitalize leading-snug">
          {item.name}
          {item.quantity != null && (
            <span className="ml-2 text-sm text-ink-soft">
              {trimNum(item.quantity)}
              {item.unit && item.unit !== "piece" ? ` ${item.unit}` : ""}
            </span>
          )}
        </span>
        <button
          className="text-ink-faint opacity-0 transition-all hover:text-terracotta group-hover:opacity-100"
          title="Remove"
          onClick={() =>
            startTransition(async () => {
              apply({ kind: "delete", id: item.id });
              await deleteShoppingItem(item.id);
            })
          }
        >
          <IconTrash size={15} />
        </button>
      </li>
    );
  }

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const clean = name.trim();
          if (!clean) return;
          setName("");
          startTransition(() => addShoppingItem(clean));
        }}
      >
        <input
          className="input flex-1"
          placeholder="Add an item — “good bread”, “280 g halloumi”…"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <button className="btn-primary !px-4" type="submit" disabled={!name.trim() || pending}>
          <IconPlus size={16} />
        </button>
      </form>

      {optimistic.length === 0 ? (
        <div className="card px-6 py-14 text-center">
          <p className="font-display text-xl italic text-ink-soft">The list is empty.</p>
          <p className="mt-2 text-sm text-ink-faint">
            Add items above, or send a week of meal plans here from the Plan page.
          </p>
        </div>
      ) : (
        <>
          <ul className="card divide-y divide-line-soft px-5 py-2">
            {open.length === 0 ? (
              <li className="py-6 text-center text-sm text-olive-deep">
                All checked off — nice work. 🧺
              </li>
            ) : (
              open.map((item) => <Row key={item.id} item={item} />)
            )}
          </ul>

          {done.length > 0 && (
            <div>
              <div className="mb-2 flex items-center justify-between px-1">
                <p className="eyebrow">In the basket ({done.length})</p>
                <button
                  className="text-xs font-medium text-ink-faint transition-colors hover:text-terracotta"
                  onClick={() =>
                    startTransition(async () => {
                      apply({ kind: "clearChecked" });
                      await clearCheckedItems();
                    })
                  }
                >
                  Clear checked
                </button>
              </div>
              <ul className="card divide-y divide-line-soft px-5 py-2 opacity-70">
                {done.map((item) => (
                  <Row key={item.id} item={item} />
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </div>
  );
}
