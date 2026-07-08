/**
 * Unit system: canonical unit keys, conversion to grams (via FDC portion data
 * where needed), and metric ⇄ US display conversion.
 *
 * Base units: grams (mass), millilitres (volume), each (count).
 */

export type UnitKind = "mass" | "volume" | "count";

export interface UnitDef {
  key: string;
  label: string;
  kind: UnitKind;
  /** grams per unit (mass) or ml per unit (volume); 1 for count units */
  toBase: number;
}

export const UNITS: UnitDef[] = [
  // mass — metric first (primary system)
  { key: "g", label: "g", kind: "mass", toBase: 1 },
  { key: "kg", label: "kg", kind: "mass", toBase: 1000 },
  { key: "mg", label: "mg", kind: "mass", toBase: 0.001 },
  { key: "oz", label: "oz", kind: "mass", toBase: 28.3495 },
  { key: "lb", label: "lb", kind: "mass", toBase: 453.592 },
  // volume
  { key: "ml", label: "ml", kind: "volume", toBase: 1 },
  { key: "l", label: "l", kind: "volume", toBase: 1000 },
  { key: "tsp", label: "tsp", kind: "volume", toBase: 4.92892 },
  { key: "tbsp", label: "tbsp", kind: "volume", toBase: 14.7868 },
  { key: "cup", label: "cup", kind: "volume", toBase: 236.588 },
  { key: "floz", label: "fl oz", kind: "volume", toBase: 29.5735 },
  // count
  { key: "piece", label: "piece", kind: "count", toBase: 1 },
  { key: "clove", label: "clove", kind: "count", toBase: 1 },
  { key: "slice", label: "slice", kind: "count", toBase: 1 },
  { key: "can", label: "can", kind: "count", toBase: 1 },
  { key: "bunch", label: "bunch", kind: "count", toBase: 1 },
  { key: "sprig", label: "sprig", kind: "count", toBase: 1 },
  { key: "pinch", label: "pinch", kind: "count", toBase: 1 },
];

const UNIT_MAP = new Map(UNITS.map((u) => [u.key, u]));

const ALIASES: Record<string, string> = {
  gram: "g", grams: "g", gr: "g",
  kilogram: "kg", kilograms: "kg", kilo: "kg",
  milligram: "mg", milligrams: "mg",
  ounce: "oz", ounces: "oz",
  pound: "lb", pounds: "lb", lbs: "lb",
  milliliter: "ml", millilitre: "ml", milliliters: "ml", millilitres: "ml",
  liter: "l", litre: "l", liters: "l", litres: "l",
  teaspoon: "tsp", teaspoons: "tsp", tsps: "tsp",
  tablespoon: "tbsp", tablespoons: "tbsp", tbs: "tbsp", tbsps: "tbsp",
  cups: "cup", c: "cup",
  "fl oz": "floz", "fluid ounce": "floz", "fluid ounces": "floz",
  pieces: "piece", whole: "piece", each: "piece", unit: "piece", units: "piece",
  cloves: "clove", slices: "slice", cans: "can", bunches: "bunch",
  sprigs: "sprig", pinches: "pinch",
};

export function normalizeUnit(raw: string): string {
  const k = raw.trim().toLowerCase();
  if (UNIT_MAP.has(k)) return k;
  return ALIASES[k] ?? k;
}

export function unitDef(key: string): UnitDef | undefined {
  return UNIT_MAP.get(normalizeUnit(key));
}

export function unitKind(key: string): UnitKind {
  return unitDef(key)?.kind ?? "count";
}

/** Simplified portion info stored in NutritionCache. */
export interface PortionInfo {
  /** e.g. [{ unit: "cup", gramsPerUnit: 240 }, { unit: "piece", gramsPerUnit: 50 }] */
  portions: { unit: string; gramsPerUnit: number }[];
  /** grams per millilitre, derived from FDC volume portions */
  density: number | null;
}

export interface GramResult {
  grams: number | null;
  /** true when a fallback (e.g. density of water) was used */
  approx: boolean;
}

/**
 * Convert a recipe line quantity to grams using FDC reference portions.
 * Never guesses count units: with no portion data, returns null so the
 * ingredient is flagged instead of silently mis-counted.
 */
export function toGrams(
  quantity: number,
  unitKey: string,
  info: PortionInfo | null
): GramResult {
  const def = unitDef(unitKey);
  if (!def) return { grams: null, approx: false };

  if (def.kind === "mass") {
    return { grams: quantity * def.toBase, approx: false };
  }

  if (def.kind === "volume") {
    const ml = quantity * def.toBase;
    // Exact portion for this specific unit (e.g. FDC lists "1 cup = 240 g")
    const exact = info?.portions.find((p) => p.unit === def.key);
    if (exact) return { grams: quantity * exact.gramsPerUnit, approx: false };
    if (info?.density) return { grams: ml * info.density, approx: false };
    // Fall back to water density, flagged as approximate.
    return { grams: ml, approx: true };
  }

  // count units
  const key = normalizeUnit(unitKey);
  const match =
    info?.portions.find((p) => p.unit === key) ??
    (key === "piece"
      ? info?.portions.find((p) => unitKind(p.unit) === "count")
      : undefined);
  if (match) return { grams: quantity * match.gramsPerUnit, approx: false };
  if (key === "pinch") return { grams: quantity * 0.3, approx: true };
  return { grams: null, approx: false };
}

/* ── Display conversion (metric ⇄ US) ─────────────────────────── */

export type UnitSystem = "metric" | "us";

export interface DisplayQty {
  value: number;
  unit: string;
  /** render as fraction (US style) instead of decimal */
  fractional: boolean;
}

/** Convert an entered quantity to the requested display system. */
export function toDisplay(
  quantity: number,
  unitKey: string,
  system: UnitSystem
): DisplayQty {
  const def = unitDef(unitKey);
  if (!def || def.kind === "count") {
    return { value: quantity, unit: unitLabel(unitKey), fractional: true };
  }

  if (def.kind === "mass") {
    const grams = quantity * def.toBase;
    if (system === "metric") {
      return grams >= 1000
        ? { value: grams / 1000, unit: "kg", fractional: false }
        : { value: grams, unit: "g", fractional: false };
    }
    return grams >= 453.592
      ? { value: grams / 453.592, unit: "lb", fractional: true }
      : { value: grams / 28.3495, unit: "oz", fractional: true };
  }

  // volume
  const ml = quantity * def.toBase;
  if (system === "metric") {
    return ml >= 1000
      ? { value: ml / 1000, unit: "l", fractional: false }
      : { value: ml, unit: "ml", fractional: false };
  }
  if (ml >= 59) return { value: ml / 236.588, unit: "cup", fractional: true };
  if (ml >= 14) return { value: ml / 14.7868, unit: "tbsp", fractional: true };
  return { value: ml / 4.92892, unit: "tsp", fractional: true };
}

export function unitLabel(key: string): string {
  return unitDef(key)?.label ?? key;
}
