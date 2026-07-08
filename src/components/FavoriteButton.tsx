"use client";

import { useOptimistic, useTransition } from "react";
import { toggleFavorite } from "@/lib/actions";
import { IconHeart } from "./Icons";

export default function FavoriteButton({
  recipeId,
  isFavorite,
  size = 18,
  className = "",
}: {
  recipeId: string;
  isFavorite: boolean;
  size?: number;
  className?: string;
}) {
  const [, startTransition] = useTransition();
  const [optimistic, setOptimistic] = useOptimistic(isFavorite);

  return (
    <button
      aria-label={optimistic ? "Remove from favorites" : "Mark as favorite"}
      title={optimistic ? "Remove from favorites" : "Mark as favorite"}
      className={`inline-flex h-9 w-9 items-center justify-center rounded-full transition-all duration-200 active:scale-75 ${
        optimistic
          ? "text-terracotta"
          : "text-ink-faint hover:text-terracotta"
      } ${className}`}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        startTransition(async () => {
          setOptimistic(!optimistic);
          await toggleFavorite(recipeId);
        });
      }}
    >
      <IconHeart size={size} filled={optimistic} />
    </button>
  );
}
