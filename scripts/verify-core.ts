/**
 * Sanity checks for the nutrition engine against the LIVE USDA FDC API.
 * Run: npx tsx scripts/verify-core.ts   (uses DEMO_KEY unless FDC_API_KEY set)
 */
import { getFoodFull, scoreMatch, searchFoods, MATCH_THRESHOLD } from "../src/lib/fdc";
import { toFraction, trimNum } from "../src/lib/format";
import { toDisplay, toGrams } from "../src/lib/units";

let failures = 0;
function check(label: string, ok: boolean, detail = "") {
  console.log(`${ok ? "✓" : "✗ FAIL"} ${label}${detail ? ` — ${detail}` : ""}`);
  if (!ok) failures++;
}

async function main() {
  /* unit math */
  check("220 g → 220 g", toGrams(220, "g", null).grams === 220);
  check("1 kg → 1000 g", toGrams(1, "kg", null).grams === 1000);
  check("2 oz ≈ 56.7 g", Math.abs((toGrams(2, "oz", null).grams ?? 0) - 56.699) < 0.01);
  const cupFlour = toGrams(1, "cup", { portions: [{ unit: "cup", gramsPerUnit: 125 }], density: null });
  check("1 cup flour w/ portion → 125 g exact", cupFlour.grams === 125 && !cupFlour.approx);
  const mlOil = toGrams(100, "ml", { portions: [], density: 0.92 });
  check("100 ml oil @ ρ=0.92 → 92 g", Math.abs((mlOil.grams ?? 0) - 92) < 0.01);
  const noInfo = toGrams(2, "piece", null);
  check("2 pieces w/o portion → null (flagged, not guessed)", noInfo.grams === null);
  const water = toGrams(250, "ml", { portions: [], density: null });
  check("250 ml w/o density → 250 g approx-flagged", water.grams === 250 && water.approx);

  /* display conversion */
  const d1 = toDisplay(250, "g", "us");
  check("250 g → oz (US)", d1.unit === "oz" && Math.abs(d1.value - 8.82) < 0.01);
  const d2 = toDisplay(500, "ml", "us");
  check("500 ml → cups (US)", d2.unit === "cup" && Math.abs(d2.value - 2.11) < 0.01);
  const d3 = toDisplay(2, "cup", "metric");
  check("2 cups → ml (metric)", d3.unit === "ml" && Math.abs(d3.value - 473.2) < 0.1);
  check("fraction 1.5 → 1½", toFraction(1.5) === "1½");
  check("fraction 0.25 → ¼", toFraction(0.25) === "¼");
  check("trim 236.588 → 237", trimNum(236.588) === "237");

  /* match scoring */
  check(
    "'olive oil' matches 'Oil, olive, salad or cooking'",
    scoreMatch("olive oil", "Oil, olive, salad or cooking") >= MATCH_THRESHOLD
  );
  check(
    "'chicken breast' matches 'Chicken, broilers or fryers, breast, meat only, raw'",
    scoreMatch("chicken breast", "Chicken, broilers or fryers, breast, meat only, raw") >= MATCH_THRESHOLD
  );
  check(
    "'saffron' does NOT match 'Beef, ground, raw'",
    scoreMatch("saffron", "Beef, ground, raw") < 0.35
  );

  /* live FDC */
  console.log("\n→ live USDA FDC checks (DEMO_KEY)…");
  const hits = await searchFoods("butter, salted", 5);
  check("search returns results", hits.length > 0, `${hits.length} hits`);
  const best = hits
    .map((h) => ({ h, s: scoreMatch("butter", h.description) }))
    .sort((a, b) => b.s - a.s)[0];
  check("best butter hit has calories per 100g", best.h.nutrients.calories != null, `${best.h.description}: ${best.h.nutrients.calories} kcal`);
  check("butter kcal plausible (600–800)", (best.h.nutrients.calories ?? 0) > 600 && (best.h.nutrients.calories ?? 0) < 800);

  const full = await getFoodFull(best.h.fdcId);
  check("detail endpoint returns nutrients", full.nutrients.calories != null);
  check(
    "butter portions parsed (cup/tbsp/piece)",
    full.portions.portions.length > 0,
    JSON.stringify(full.portions.portions.slice(0, 3))
  );
  if (full.portions.density) {
    check("butter density plausible (0.8–1.1 g/ml)", full.portions.density > 0.8 && full.portions.density < 1.1, `ρ=${full.portions.density.toFixed(3)}`);
    const tbsp = toGrams(1, "tbsp", full.portions);
    check("1 tbsp butter ≈ 13–15 g", (tbsp.grams ?? 0) > 12 && (tbsp.grams ?? 0) < 16, `${tbsp.grams?.toFixed(1)} g`);
  }

  console.log(failures === 0 ? "\nAll checks passed." : `\n${failures} check(s) FAILED.`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
