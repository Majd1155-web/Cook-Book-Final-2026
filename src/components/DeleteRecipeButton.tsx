"use client";

import { useTransition } from "react";
import { deleteRecipe } from "@/lib/actions";
import { IconTrash } from "./Icons";

export default function DeleteRecipeButton({ recipeId, title }: { recipeId: string; title: string }) {
  const [pending, startTransition] = useTransition();
  return (
    <button
      className="btn-icon hover:!border-terracotta-deep hover:!text-terracotta-deep"
      title="Delete recipe"
      disabled={pending}
      onClick={() => {
        if (confirm(`Delete “${title}” for both of you? This can't be undone.`)) {
          startTransition(() => deleteRecipe(recipeId));
        }
      }}
    >
      <IconTrash size={16} />
    </button>
  );
}
