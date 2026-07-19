/**
 * Provider-agnostic AI client.
 *
 * Default provider: Google Gemini (free tier — get a key at
 * https://aistudio.google.com/apikey, no credit card needed).
 * Fallback: any OpenAI-compatible endpoint (OpenAI, Groq, OpenRouter…)
 * via OPENAI_API_KEY (+ optional AI_BASE_URL / AI_MODEL).
 *
 * All calls return strict JSON parsed into a caller-supplied shape.
 */

export function aiConfigured(): boolean {
  return !!(process.env.GEMINI_API_KEY || process.env.OPENAI_API_KEY);
}

export const AI_NOT_CONFIGURED_MSG =
  "AI isn't configured yet. Add a free GEMINI_API_KEY (aistudio.google.com/apikey) to your environment and redeploy.";

interface AiCallOpts {
  system: string;
  user: string;
  /** data URL (data:image/jpeg;base64,...) for vision requests */
  imageDataUrl?: string;
  temperature?: number;
  maxTokens?: number;
}

/* ── Gemini ───────────────────────────────────────────────────── */

/**
 * Google retires model names on the free tier without much warning, so we
 * never hard-depend on one. Candidates are tried in order; the first that
 * answers is cached for the rest of the process. GEMINI_MODEL (env) always
 * gets first try.
 */
const GEMINI_FALLBACKS = [
  "gemini-flash-latest", // rolling alias — always points at the current flash
  "gemini-3-flash",
  "gemini-3.0-flash",
  "gemini-2.5-flash", // still works for keys created before mid-2026
  "gemini-flash-lite-latest",
];
let workingGeminiModel: string | null = null;

function geminiCandidates(): string[] {
  const list = [
    ...(workingGeminiModel ? [workingGeminiModel] : []),
    ...(process.env.GEMINI_MODEL ? [process.env.GEMINI_MODEL] : []),
    ...GEMINI_FALLBACKS,
  ];
  return Array.from(new Set(list));
}

async function geminiGenerate(opts: AiCallOpts, jsonMode: boolean): Promise<string> {
  const key = process.env.GEMINI_API_KEY!;
  const parts: object[] = [{ text: opts.user }];
  if (opts.imageDataUrl) {
    const m = opts.imageDataUrl.match(/^data:(image\/[a-z+]+);base64,([\s\S]+)$/);
    if (!m) throw new Error("Bad image data URL");
    parts.push({ inlineData: { mimeType: m[1], data: m[2] } });
  }

  let lastErr: Error | null = null;
  for (const model of geminiCandidates()) {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: opts.system }] },
          contents: [{ role: "user", parts }],
          generationConfig: {
            ...(jsonMode ? { responseMimeType: "application/json" } : {}),
            temperature: opts.temperature ?? 0.8,
            maxOutputTokens: opts.maxTokens ?? 8192,
          },
        }),
      }
    );

    if (res.ok) {
      const data = await res.json();
      const text = data?.candidates?.[0]?.content?.parts
        ?.map((p: any) => p.text ?? "")
        .join("");
      if (!text) throw new Error("Gemini returned an empty response");
      workingGeminiModel = model;
      return text;
    }

    const body = await res.text();
    // Retired/unknown model → quietly try the next candidate.
    if (res.status === 404 || /no longer available|not found/i.test(body)) {
      console.warn(`[ai] Gemini model "${model}" unavailable — trying next candidate.`);
      lastErr = new Error(`Gemini model ${model}: ${body.slice(0, 160)}`);
      continue;
    }
    throw new Error(`Gemini ${res.status}: ${body.slice(0, 300)}`);
  }
  throw new Error(
    `No Gemini model available for this API key (tried: ${geminiCandidates().join(", ")}). ` +
      `Set GEMINI_MODEL in your env to a model your key supports. Last error: ${lastErr?.message}`
  );
}

async function callGemini(opts: AiCallOpts): Promise<string> {
  return geminiGenerate(opts, true);
}

/* ── OpenAI-compatible ────────────────────────────────────────── */

async function callOpenAICompat(opts: AiCallOpts): Promise<string> {
  const key = process.env.OPENAI_API_KEY!;
  const base = (process.env.AI_BASE_URL || "https://api.openai.com/v1").replace(/\/$/, "");
  const model = process.env.AI_MODEL || "gpt-4o-mini";

  const content: any = opts.imageDataUrl
    ? [
        { type: "text", text: opts.user },
        { type: "image_url", image_url: { url: opts.imageDataUrl } },
      ]
    : opts.user;

  const res = await fetch(`${base}/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model,
      messages: [
        { role: "system", content: opts.system },
        { role: "user", content },
      ],
      response_format: { type: "json_object" },
      temperature: opts.temperature ?? 0.8,
      max_tokens: opts.maxTokens ?? 4096,
    }),
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`AI provider ${res.status}: ${body.slice(0, 300)}`);
  }
  const data = await res.json();
  const text = data?.choices?.[0]?.message?.content;
  if (!text) throw new Error("AI provider returned an empty response");
  return text;
}

/* ── JSON helper ──────────────────────────────────────────────── */

function extractJson(raw: string): string {
  let s = raw.trim();
  // strip markdown fences if a model adds them despite JSON mode
  s = s.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "");
  const first = s.search(/[[{]/);
  if (first > 0) s = s.slice(first);
  return s;
}

/** Call the configured AI and parse a JSON object out of the response. */
export async function aiJson<T>(opts: AiCallOpts): Promise<T> {
  if (!aiConfigured()) throw new Error(AI_NOT_CONFIGURED_MSG);
  const call = process.env.GEMINI_API_KEY ? callGemini : callOpenAICompat;

  let lastErr: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const raw = await call(opts);
      return JSON.parse(extractJson(raw)) as T;
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error("AI call failed");
}

/** Call the configured AI and return plain text (chat-style responses). */
export async function aiText(opts: AiCallOpts): Promise<string> {
  if (!aiConfigured()) throw new Error(AI_NOT_CONFIGURED_MSG);
  if (process.env.GEMINI_API_KEY) {
    return geminiGenerate(
      { ...opts, temperature: opts.temperature ?? 0.6, maxTokens: opts.maxTokens ?? 4096 },
      false
    );
  }
  const key = process.env.OPENAI_API_KEY!;
  const base = (process.env.AI_BASE_URL || "https://api.openai.com/v1").replace(/\/$/, "");
  const model = process.env.AI_MODEL || "gpt-4o-mini";
  const res = await fetch(`${base}/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model,
      messages: [
        { role: "system", content: opts.system },
        { role: "user", content: opts.user },
      ],
      temperature: opts.temperature ?? 0.6,
      max_tokens: opts.maxTokens ?? 2048,
    }),
  });
  if (!res.ok) throw new Error(`AI provider ${res.status}`);
  const data = await res.json();
  const text = data?.choices?.[0]?.message?.content;
  if (!text) throw new Error("Empty response");
  return String(text).trim();
}

/* ── Shared recipe-draft shape (AI output → editor prefill) ───── */

export interface AiRecipeDraft {
  title: string;
  description: string;
  cuisine: string;
  servings: number;
  prepMin: number;
  cookMin: number;
  tags: string[];
  ingredients: { quantity: number; unit: string; name: string; note?: string }[];
  steps: string[];
  estPerServing?: { calories?: number; protein?: number; carbs?: number; fat?: number };
  whyItFits?: string;
}

const ALLOWED_UNITS = new Set([
  "g", "kg", "mg", "oz", "lb", "ml", "l", "tsp", "tbsp", "cup", "floz",
  "piece", "clove", "slice", "can", "bunch", "sprig", "pinch",
]);

/** Defensive cleanup of an AI-produced draft so junk never reaches the editor. */
export function sanitizeDraft(raw: any): AiRecipeDraft | null {
  if (!raw || typeof raw.title !== "string" || !Array.isArray(raw.ingredients)) return null;
  const num = (v: any, def: number, min: number, max: number) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : def;
  };
  const ingredients = raw.ingredients
    .filter((i: any) => i && typeof i.name === "string" && Number(i.quantity) > 0)
    .slice(0, 40)
    .map((i: any) => ({
      quantity: Math.min(100000, Number(i.quantity)),
      unit: ALLOWED_UNITS.has(String(i.unit).toLowerCase().trim())
        ? String(i.unit).toLowerCase().trim()
        : "g",
      name: String(i.name).slice(0, 120).toLowerCase().trim(),
      note: typeof i.note === "string" ? i.note.slice(0, 160) : "",
    }));
  const steps = (Array.isArray(raw.steps) ? raw.steps : [])
    .filter((s: any) => typeof s === "string" && s.trim())
    .slice(0, 30)
    .map((s: string) => s.trim().slice(0, 1500));
  if (!ingredients.length || !steps.length) return null;

  return {
    title: raw.title.slice(0, 140).trim(),
    description: typeof raw.description === "string" ? raw.description.slice(0, 600).trim() : "",
    cuisine: typeof raw.cuisine === "string" ? raw.cuisine.slice(0, 50).trim() : "",
    servings: num(raw.servings, 2, 1, 16),
    prepMin: num(raw.prepMin, 15, 0, 600),
    cookMin: num(raw.cookMin, 20, 0, 900),
    tags: (Array.isArray(raw.tags) ? raw.tags : [])
      .filter((t: any) => typeof t === "string" && t.trim())
      .slice(0, 8)
      .map((t: string) => t.toLowerCase().trim().slice(0, 30)),
    ingredients,
    steps,
    estPerServing:
      raw.estPerServing && typeof raw.estPerServing === "object"
        ? {
            calories: numOrU(raw.estPerServing.calories),
            protein: numOrU(raw.estPerServing.protein),
            carbs: numOrU(raw.estPerServing.carbs),
            fat: numOrU(raw.estPerServing.fat),
          }
        : undefined,
    whyItFits: typeof raw.whyItFits === "string" ? raw.whyItFits.slice(0, 300) : undefined,
  };
}

function numOrU(v: any): number | undefined {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : undefined;
}
