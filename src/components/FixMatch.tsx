"use client";

/**
 * Visible, honest handling of nutrition uncertainty: each flagged ingredient
 * can be re-matched against USDA FDC search results or given manual
 * per-100 g values. Nothing is silently guessed.
 */
import { useState, useTransition } from "react";
import { fixMatch, retryMatch, setManualNutrition } from "@/lib/actions";
import { IconAlert, IconCheck, IconSearch } from "./Icons";

export interface FlaggedIngredient {
  ingredientId: string;
  name: string;
  message: string;
}

interface SearchResult {
  fdcId: number;
  description: string;
  dataType: string;
  caloriesPer100g: number | null;
  proteinPer100g: number | null;
  score: number;
}

export default function FixMatchSection({
  items,
  recipeId,
}: {
  items: FlaggedIngredient[];
  recipeId: string;
}) {
  if (items.length === 0) return null;
  return (
    <section className="card overflow-hidden border-apricot/50">
      <div className="flex items-center gap-2 border-b border-line-soft bg-apricot/10 px-5 py-3">
        <IconAlert size={16} className="text-terracotta" />
        <h3 className="font-display text-lg font-semibold">
          Nutrition needs a hand ({items.length})
        </h3>
      </div>
      <ul className="divide-y divide-line-soft">
        {items.map((item) => (
          <FixMatchRow key={item.ingredientId} item={item} recipeId={recipeId} />
        ))}
      </ul>
    </section>
  );
}

function FixMatchRow({ item, recipeId }: { item: FlaggedIngredient; recipeId: string }) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"search" | "manual">("search");
  const [pending, startTransition] = useTransition();

  return (
    <li className="px-5 py-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold capitalize">{item.name}</p>
          <p className="mt-0.5 text-xs leading-relaxed text-ink-soft">{item.message}</p>
        </div>
        <button className="btn-ghost shrink-0 !px-3 !py-1.5 !text-xs" onClick={() => setOpen(!open)}>
          {open ? "Close" : "Fix"}
        </button>
      </div>

      {open && (
        <div className="rise mt-4 space-y-4">
          <div className="flex gap-2 text-xs font-semibold">
            <button
              onClick={() => setTab("search")}
              className={`rounded-full px-3 py-1.5 transition-colors ${
                tab === "search" ? "bg-olive text-cream" : "bg-paper-deep text-ink-soft"
              }`}
            >
              Search USDA
            </button>
            <button
              onClick={() => setTab("manual")}
              className={`rounded-full px-3 py-1.5 transition-colors ${
                tab === "manual" ? "bg-olive text-cream" : "bg-paper-deep text-ink-soft"
              }`}
            >
              Enter manually
            </button>
            <button
              disabled={pending}
              onClick={() => startTransition(() => retryMatch(item.ingredientId, recipeId))}
              className="ml-auto rounded-full px-3 py-1.5 text-ink-faint transition-colors hover:text-terracotta disabled:opacity-50"
            >
              {pending ? "Matching…" : "Retry auto-match"}
            </button>
          </div>

          {tab === "search" ? (
            <FdcSearch ingredientId={item.ingredientId} initialQuery={item.name} recipeId={recipeId} />
          ) : (
            <ManualForm ingredientId={item.ingredientId} recipeId={recipeId} />
          )}
        </div>
      )}
    </li>
  );
}

function FdcSearch({
  ingredientId,
  initialQuery,
  recipeId,
}: {
  ingredientId: string;
  initialQuery: string;
  recipeId: string;
}) {
  const [q, setQ] = useState(initialQuery);
  const [results, setResults] = useState<SearchResult[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  async function search() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/fdc/search?q=${encodeURIComponent(q)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Search failed");
      setResults(data.results);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Search failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <input
          className="input flex-1 !py-2 !text-sm"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && search()}
          placeholder="e.g. chicken thigh, boneless, raw"
        />
        <button className="btn-ghost !px-3.5" onClick={search} disabled={busy || !q.trim()}>
          <IconSearch size={15} />
        </button>
      </div>
      {error && <p className="text-xs text-terracotta-deep">{error}</p>}
      {busy && <p className="text-xs text-ink-faint">Searching USDA FoodData Central…</p>}
      {results && results.length === 0 && (
        <p className="text-xs text-ink-faint">No USDA foods found — try simpler words, or enter values manually.</p>
      )}
      {results && results.length > 0 && (
        <ul className="max-h-64 space-y-1.5 overflow-y-auto pr-1">
          {results.map((r) => (
            <li
              key={r.fdcId}
              className="flex items-center justify-between gap-3 rounded-xl border border-line-soft bg-paper px-3 py-2"
            >
              <div className="min-w-0">
                <p className="truncate text-[13px] font-medium">{r.description}</p>
                <p className="text-[11px] text-ink-faint">
                  {r.dataType} · {r.caloriesPer100g != null ? `${Math.round(r.caloriesPer100g)} kcal` : "— kcal"}
                  {r.proteinPer100g != null && ` · ${r.proteinPer100g.toFixed(1)} g protein`} / 100 g
                </p>
              </div>
              <button
                disabled={pending}
                onClick={() => startTransition(() => fixMatch(ingredientId, r.fdcId, recipeId))}
                className="btn-primary shrink-0 !px-3 !py-1.5 !text-xs"
              >
                <IconCheck size={13} /> Use
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const MANUAL_FIELDS = [
  { key: "calories", label: "kcal", required: true },
  { key: "protein", label: "Protein (g)" },
  { key: "fat", label: "Fat (g)" },
  { key: "carbs", label: "Carbs (g)" },
  { key: "fiber", label: "Fiber (g)" },
  { key: "sugar", label: "Sugar (g)" },
  { key: "sodium", label: "Sodium (mg)" },
] as const;

function ManualForm({ ingredientId, recipeId }: { ingredientId: string; recipeId: string }) {
  const [values, setValues] = useState<Record<string, string>>({});
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function submit() {
    const payload: Record<string, number | null> = {};
    for (const f of MANUAL_FIELDS) {
      const raw = values[f.key]?.trim();
      payload[f.key] = raw ? Number(raw) : null;
    }
    if (payload.calories == null || Number.isNaN(payload.calories)) {
      setError("Calories per 100 g is required.");
      return;
    }
    startTransition(async () => {
      const res = await setManualNutrition(ingredientId, payload, recipeId);
      if (res?.error) setError(res.error);
    });
  }

  return (
    <div className="space-y-3">
      <p className="text-xs text-ink-faint">Values per 100 g (check the package label).</p>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
        {MANUAL_FIELDS.map((f) => (
          <div key={f.key}>
            <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-ink-soft">
              {f.label}
              {"required" in f && f.required ? " *" : ""}
            </label>
            <input
              type="number"
              min={0}
              step="any"
              className="input !px-2.5 !py-1.5 !text-sm"
              value={values[f.key] ?? ""}
              onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
            />
          </div>
        ))}
      </div>
      {error && <p className="text-xs text-terracotta-deep">{error}</p>}
      <button className="btn-primary !px-4 !py-2 !text-xs" onClick={submit} disabled={pending}>
        {pending ? "Saving…" : "Save values"}
      </button>
    </div>
  );
}
