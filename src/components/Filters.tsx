"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { IconHeart, IconSearch, IconX } from "./Icons";

export default function Filters({
  tags,
  cuisines,
}: {
  tags: { name: string; count: number }[];
  cuisines: string[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [q, setQ] = useState(params.get("q") ?? "");
  const debounce = useRef<ReturnType<typeof setTimeout>>();

  const activeTag = params.get("tag") ?? "";
  const activeCuisine = params.get("cuisine") ?? "";
  const maxTime = params.get("maxTime") ?? "";
  const fav = params.get("fav") === "1";

  function setParam(key: string, value: string | null) {
    const next = new URLSearchParams(params.toString());
    if (value) next.set(key, value);
    else next.delete(key);
    router.replace(`${pathname}?${next.toString()}`, { scroll: false });
  }

  // debounce free-text search
  useEffect(() => {
    clearTimeout(debounce.current);
    debounce.current = setTimeout(() => {
      if ((params.get("q") ?? "") !== q) setParam("q", q || null);
    }, 350);
    return () => clearTimeout(debounce.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const hasFilters = !!(activeTag || activeCuisine || maxTime || fav || params.get("q"));

  return (
    <div className="space-y-4">
      <div className="no-scrollbar -mx-1 flex items-center gap-3 overflow-x-auto px-1 pb-1 sm:flex-wrap sm:overflow-visible">
        <div className="relative w-56 shrink-0 sm:w-auto sm:min-w-0 sm:flex-1 sm:max-w-sm">
          <IconSearch
            size={17}
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-faint"
          />
          <input
            className="input !pl-10"
            placeholder="Search title, ingredient, cuisine…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>

        <select
          className="input w-auto shrink-0 !py-2.5 text-sm"
          value={activeCuisine}
          onChange={(e) => setParam("cuisine", e.target.value || null)}
        >
          <option value="">Any cuisine</option>
          {cuisines.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>

        <select
          className="input w-auto shrink-0 !py-2.5 text-sm"
          value={maxTime}
          onChange={(e) => setParam("maxTime", e.target.value || null)}
        >
          <option value="">Any time</option>
          <option value="20">≤ 20 min</option>
          <option value="30">≤ 30 min</option>
          <option value="45">≤ 45 min</option>
          <option value="60">≤ 1 hour</option>
        </select>

        <button
          className={`btn-ghost shrink-0 !py-2 ${fav ? "!border-terracotta !text-terracotta" : ""}`}
          onClick={() => setParam("fav", fav ? null : "1")}
        >
          <IconHeart size={15} filled={fav} /> Favorites
        </button>

        {hasFilters && (
          <button
            className="flex items-center gap-1 text-sm text-ink-faint transition-colors hover:text-terracotta"
            onClick={() => {
              setQ("");
              router.replace(pathname, { scroll: false });
            }}
          >
            <IconX size={14} /> Clear
          </button>
        )}
      </div>

      {tags.length > 0 && (
        <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
          {tags.map((t) => (
            <button
              key={t.name}
              onClick={() => setParam("tag", activeTag === t.name ? null : t.name)}
              className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-all duration-200 active:scale-95 ${
                activeTag === t.name
                  ? "border-terracotta bg-terracotta text-cream shadow-warm"
                  : "border-line bg-cream text-ink-soft hover:border-terracotta hover:text-terracotta"
              }`}
            >
              {t.name}
              <span className="ml-1 opacity-50">{t.count}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
