"use client";

/**
 * The in-kitchen half of the recipe page: servings scaling, metric ⇄ US
 * unit toggle, ingredient check-off, and the nutrition panel (which scales
 * with servings in "whole recipe" mode).
 */
import { useMemo, useState } from "react";
import type { NutrientValues } from "@/lib/fdc";
import { formatQty } from "@/lib/format";
import { toDisplay, type UnitSystem } from "@/lib/units";
import { IconAlert, IconCheck } from "./Icons";

export interface LineData {
  id: string;
  quantity: number;
  unit: string;
  name: string;
  note: string;
  flagged: boolean;
}

export interface NutritionData {
  perServing: NutrientValues;
  coverage: number;
  includedLines: number;
  totalLines: number;
}

export default function RecipeKitchen({
  baseServings,
  lines,
  nutrition,
}: {
  baseServings: number;
  lines: LineData[];
  nutrition: NutritionData;
}) {
  const [servings, setServings] = useState(baseServings);
  const [system, setSystem] = useState<UnitSystem>("metric");
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const factor = servings / Math.max(1, baseServings);

  function toggle(id: string) {
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <div className="space-y-6">
      {/* servings + units */}
      <div className="card flex items-center justify-between gap-3 p-4">
        <div className="flex items-center gap-3">
          <div className="flex items-center rounded-full border border-line bg-paper">
            <button
              className="h-9 w-9 rounded-full text-lg font-medium text-ink-soft transition-all hover:text-terracotta active:scale-90 disabled:opacity-30"
              onClick={() => setServings((s) => Math.max(1, s - 1))}
              disabled={servings <= 1}
              aria-label="Fewer servings"
            >
              −
            </button>
            <span
              key={servings}
              className="qty-pop w-10 text-center font-display text-xl font-semibold"
            >
              {servings}
            </span>
            <button
              className="h-9 w-9 rounded-full text-lg font-medium text-ink-soft transition-all hover:text-terracotta active:scale-90"
              onClick={() => setServings((s) => Math.min(64, s + 1))}
              aria-label="More servings"
            >
              +
            </button>
          </div>
          <div className="text-xs leading-tight text-ink-soft">
            servings
            {servings !== baseServings && (
              <button
                className="block text-terracotta hover:underline"
                onClick={() => setServings(baseServings)}
              >
                reset to {baseServings}
              </button>
            )}
          </div>
        </div>

        <div className="flex rounded-full border border-line bg-paper p-0.5 text-xs font-semibold">
          {(["metric", "us"] as const).map((s) => (
            <button
              key={s}
              onClick={() => setSystem(s)}
              className={`rounded-full px-3 py-1.5 transition-all ${
                system === s ? "bg-terracotta text-cream shadow-warm" : "text-ink-soft"
              }`}
            >
              {s === "metric" ? "g · ml" : "oz · cups"}
            </button>
          ))}
        </div>
      </div>

      {/* ingredients */}
      <div>
        <h2 className="mb-4 font-display text-2xl font-semibold tracking-tight">Ingredients</h2>
        <ul className="divide-y divide-line-soft">
          {lines.map((line) => {
            const disp = toDisplay(line.quantity * factor, line.unit, system);
            const done = checked.has(line.id);
            return (
              <li key={line.id}>
                <button
                  className={`ing-row group flex w-full items-start gap-3 py-3 text-left ${
                    done ? "ing-done" : ""
                  }`}
                  onClick={() => toggle(line.id)}
                >
                  <span className="ing-box">
                    {done && <IconCheck size={14} className="ing-check text-cream" strokeWidth={3} />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="ing-text text-[15px] leading-snug">
                      <strong
                        key={`${line.id}-${servings}-${system}`}
                        className="qty-pop font-semibold tabular-nums"
                      >
                        {formatQty(disp.value, disp.fractional)}
                        {disp.unit !== "piece" ? ` ${disp.unit}` : ""}
                      </strong>{" "}
                      {line.name}
                      {line.note && <em className="text-ink-faint"> — {line.note}</em>}
                    </span>
                  </span>
                  {line.flagged && (
                    <IconAlert
                      size={15}
                      className="mt-1 shrink-0 text-apricot"
                      aria-label="Nutrition match needs attention"
                    />
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      <NutritionPanel nutrition={nutrition} servings={servings} />
    </div>
  );
}

/* ── Nutrition panel ──────────────────────────────────────────── */

const fmt = (v: number | null, digits = 0, suffix = "") =>
  v == null ? "—" : `${v.toFixed(digits)}${suffix}`;

function NutritionPanel({
  nutrition,
  servings,
}: {
  nutrition: NutritionData;
  servings: number;
}) {
  const [mode, setMode] = useState<"serving" | "recipe">("serving");
  const mult = mode === "serving" ? 1 : servings;

  const v = useMemo(() => {
    const out: Record<string, number | null> = {};
    for (const [k, val] of Object.entries(nutrition.perServing)) {
      out[k] = val == null ? null : (val as number) * mult;
    }
    return out as unknown as NutrientValues;
  }, [nutrition, mult]);

  const pKcal = (v.protein ?? 0) * 4;
  const cKcal = (v.carbs ?? 0) * 4;
  const fKcal = (v.fat ?? 0) * 9;
  const macroTotal = Math.max(1, pKcal + cKcal + fKcal);

  const macros = [
    { label: "Protein", grams: v.protein, share: pKcal / macroTotal, color: "bg-terracotta" },
    { label: "Carbs", grams: v.carbs, share: cKcal / macroTotal, color: "bg-apricot" },
    { label: "Fat", grams: v.fat, share: fKcal / macroTotal, color: "bg-olive" },
  ];

  const micros: [string, string][] = [
    ["Fiber", fmt(v.fiber, 1, " g")],
    ["Sugar", fmt(v.sugar, 1, " g")],
    ["Sat. fat", fmt(v.satFat, 1, " g")],
    ["Sodium", fmt(v.sodium, 0, " mg")],
    ["Cholesterol", fmt(v.cholesterol, 0, " mg")],
    ["Calcium", fmt(v.calcium, 0, " mg")],
    ["Iron", fmt(v.iron, 1, " mg")],
    ["Potassium", fmt(v.potassium, 0, " mg")],
    ["Vitamin C", fmt(v.vitaminC, 0, " mg")],
  ];

  return (
    <div className="card overflow-hidden">
      <div className="flex items-center justify-between border-b border-line-soft bg-paper-deep/50 px-5 py-3">
        <h3 className="font-display text-lg font-semibold">Nutrition</h3>
        <div className="flex rounded-full border border-line bg-cream p-0.5 text-[11px] font-semibold">
          <button
            onClick={() => setMode("serving")}
            className={`rounded-full px-2.5 py-1 transition-all ${
              mode === "serving" ? "bg-olive text-cream" : "text-ink-soft"
            }`}
          >
            per serving
          </button>
          <button
            onClick={() => setMode("recipe")}
            className={`rounded-full px-2.5 py-1 transition-all ${
              mode === "recipe" ? "bg-olive text-cream" : "text-ink-soft"
            }`}
          >
            whole recipe
          </button>
        </div>
      </div>

      <div className="space-y-5 p-5">
        <div className="flex items-baseline gap-2">
          <span key={`${mode}-${servings}`} className="qty-pop font-display text-5xl font-semibold tracking-tight">
            {fmt(v.calories)}
          </span>
          <span className="text-sm text-ink-soft">
            kcal {mode === "serving" ? "per serving" : `for ${servings} servings`}
          </span>
        </div>

        {/* macro bar */}
        <div>
          <div className="flex h-2.5 overflow-hidden rounded-full bg-paper-deep">
            {macros.map((m) => (
              <div
                key={m.label}
                className={`${m.color} transition-all duration-500`}
                style={{ width: `${m.share * 100}%` }}
              />
            ))}
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2">
            {macros.map((m) => (
              <div key={m.label} className="flex items-start gap-1.5">
                <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${m.color}`} />
                <div>
                  <p className="text-sm font-semibold tabular-nums">{fmt(m.grams, 1, " g")}</p>
                  <p className="text-[11px] uppercase tracking-wider text-ink-faint">{m.label}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-x-3 gap-y-2.5 border-t border-line-soft pt-4">
          {micros.map(([label, value]) => (
            <div key={label}>
              <p className="text-[13px] font-medium tabular-nums">{value}</p>
              <p className="text-[10px] uppercase tracking-wider text-ink-faint">{label}</p>
            </div>
          ))}
        </div>

        <p className="text-[11px] leading-relaxed text-ink-faint">
          Source: USDA FoodData Central.
          {nutrition.coverage < 1 && (
            <span className="text-terracotta-deep">
              {" "}
              {nutrition.includedLines} of {nutrition.totalLines} ingredients included — fix the
              flagged ones below for full accuracy.
            </span>
          )}
        </p>
      </div>
    </div>
  );
}
