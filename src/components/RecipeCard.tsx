import Image from "next/image";
import Link from "next/link";
import { formatMinutes } from "@/lib/format";
import FavoriteButton from "./FavoriteButton";
import { IconClock } from "./Icons";

export interface RecipeCardData {
  id: string;
  title: string;
  cuisine: string;
  imageUrl: string | null;
  isFavorite: boolean;
  prepMin: number;
  cookMin: number;
  servings: number;
  tags: { tag: { id: string; name: string } }[];
  createdBy: { name: string } | null;
}

export default function RecipeCard({
  recipe,
  index = 0,
}: {
  recipe: RecipeCardData;
  index?: number;
}) {
  const total = recipe.prepMin + recipe.cookMin;
  return (
    <Link
      href={`/recipes/${recipe.id}`}
      className="group rise card relative block overflow-hidden transition-shadow duration-300 hover:shadow-warm-lg"
      style={{ animationDelay: `${Math.min(index, 8) * 60}ms` }}
    >
      <div className="relative aspect-[4/3] overflow-hidden bg-paper-deep">
        {recipe.imageUrl ? (
          <Image
            src={recipe.imageUrl}
            alt={recipe.title}
            fill
            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
            className="img-zoom object-cover"
          />
        ) : (
          <div className="img-zoom flex h-full w-full items-center justify-center bg-gradient-to-br from-terracotta-soft via-paper-deep to-olive-wash">
            <span className="font-display text-7xl italic text-terracotta/50">
              {recipe.title.slice(0, 1).toUpperCase()}
            </span>
          </div>
        )}
        <div className="absolute right-2 top-2 rounded-full bg-cream/90 backdrop-blur-sm">
          <FavoriteButton recipeId={recipe.id} isFavorite={recipe.isFavorite} />
        </div>
      </div>

      <div className="p-4">
        <p className="eyebrow flex items-center gap-2">
          {recipe.cuisine || "House recipe"}
          {total > 0 && (
            <span className="flex items-center gap-1 normal-case tracking-normal text-ink-faint">
              <IconClock size={12} /> {formatMinutes(total)}
            </span>
          )}
        </p>
        <h3 className="mt-1.5 font-display text-xl font-semibold leading-snug tracking-tight transition-colors group-hover:text-terracotta-deep">
          {recipe.title}
        </h3>
        {recipe.tags.length > 0 && (
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {recipe.tags.slice(0, 3).map(({ tag }) => (
              <span key={tag.id} className="chip !py-0.5">
                {tag.name}
              </span>
            ))}
          </div>
        )}
        {recipe.createdBy && (
          <p className="mt-3 text-xs text-ink-faint">Added by {recipe.createdBy.name}</p>
        )}
      </div>
    </Link>
  );
}
