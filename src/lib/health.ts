/**
 * Evidence-based nutrition targets from published references — no guesswork:
 * - BMR: Mifflin–St Jeor equation (Mifflin et al., Am J Clin Nutr 1990)
 * - Activity multipliers: standard TDEE factors (FAO/WHO/UNU framework)
 * - Protein: ISSN Position Stand ranges (Jäger et al., JISSN 2017)
 * - Fiber: 14 g per 1,000 kcal (Institute of Medicine DRI, 2005)
 * - Sodium: < 2,300 mg/day (Dietary Guidelines for Americans 2020–2025)
 * - Free sugars: < 10% of energy (WHO guideline, 2015)
 * - Fat: 20–35% of energy (IOM AMDR); we target 30%
 */
import type { Activity, Goal, HealthProfile, Sex } from "@prisma/client";

export interface Targets {
  age: number;
  bmr: number;
  tdee: number;
  calories: number;
  proteinG: number;
  fatG: number;
  carbsG: number;
  fiberG: number;
  sodiumMgMax: number;
  sugarGMax: number;
}

const ACTIVITY_FACTOR: Record<Activity, number> = {
  SEDENTARY: 1.2,
  LIGHT: 1.375,
  MODERATE: 1.55,
  ACTIVE: 1.725,
  VERY_ACTIVE: 1.9,
};

export const ACTIVITY_LABELS: Record<Activity, string> = {
  SEDENTARY: "Sedentary (desk days, little exercise)",
  LIGHT: "Lightly active (1–3 workouts/wk)",
  MODERATE: "Moderately active (3–5 workouts/wk)",
  ACTIVE: "Active (6–7 workouts/wk)",
  VERY_ACTIVE: "Very active (physical job + training)",
};

export const GOAL_LABELS: Record<Goal, string> = {
  LOSE: "Lose fat (−500 kcal/day)",
  MAINTAIN: "Maintain",
  GAIN: "Build muscle (+350 kcal/day)",
};

/** g protein per kg bodyweight by goal — within ISSN 1.4–2.0 g/kg guidance. */
const PROTEIN_PER_KG: Record<Goal, number> = {
  LOSE: 1.8, // higher protein preserves lean mass in a deficit
  MAINTAIN: 1.4,
  GAIN: 1.8,
};

export function computeTargets(p: Pick<HealthProfile, "sex" | "birthYear" | "heightCm" | "weightKg" | "activity" | "goal">): Targets {
  const age = Math.max(10, new Date().getFullYear() - p.birthYear);

  // Mifflin–St Jeor
  const base = 10 * p.weightKg + 6.25 * p.heightCm - 5 * age;
  const bmr = Math.round(p.sex === "MALE" ? base + 5 : base - 161);

  const tdee = Math.round(bmr * ACTIVITY_FACTOR[p.activity]);

  const goalDelta = p.goal === "LOSE" ? -500 : p.goal === "GAIN" ? 350 : 0;
  const calories = Math.max(1200, tdee + goalDelta);

  const proteinG = Math.round(PROTEIN_PER_KG[p.goal] * p.weightKg);
  const fatG = Math.round((calories * 0.3) / 9); // 30% of energy
  const carbsG = Math.max(0, Math.round((calories - proteinG * 4 - fatG * 9) / 4));
  const fiberG = Math.round((calories / 1000) * 14);
  const sugarGMax = Math.round((calories * 0.1) / 4);

  return {
    age,
    bmr,
    tdee,
    calories,
    proteinG,
    fatG,
    carbsG,
    fiberG,
    sodiumMgMax: 2300,
    sugarGMax,
  };
}

export const HEALTH_REFERENCES = [
  "BMR — Mifflin–St Jeor equation (Mifflin et al., 1990)",
  "Protein — ISSN Position Stand, 1.4–2.0 g/kg/day (Jäger et al., 2017)",
  "Fiber — 14 g / 1,000 kcal (Institute of Medicine DRI, 2005)",
  "Sodium — <2,300 mg/day (Dietary Guidelines for Americans 2020–2025)",
  "Free sugars — <10% of energy (WHO, 2015)",
];

export const HEALTH_DISCLAIMER =
  "General nutrition information from published guidelines — not medical advice. For medical conditions, pregnancy, or eating-disorder history, talk to a doctor or registered dietitian.";
