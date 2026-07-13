"use client";

/**
 * The "Ideas" wizard: a warm, chat-style Q&A that briefs the AI chef,
 * then serves three brand-new recipes ready to drop into the editor.
 */
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { AiRecipeDraft } from "@/lib/ai";
import { storeDraft } from "@/lib/draft";
import { IconCheck, IconClock, IconFlame, IconPencil, IconSparkle, IconUsers, IconX } from "./Icons";

type StepKey = "mealType" | "protein" | "carb" | "time";

interface WizardStep {
  key: StepKey;
  question: string;
  options: string[];
}

const STEPS: WizardStep[] = [
  {
    key: "mealType",
    question: "What are we cooking for?",
    options: ["breakfast", "lunch", "dinner", "snack", "dessert"],
  },
  {
    key: "protein",
    question: "Pick a protein to build around.",
    options: [
      "chicken",
      "beef",
      "lamb",
      "fish & seafood",
      "eggs",
      "tofu & legumes",
      "cheese & dairy",
      "surprise me",
    ],
  },
  {
    key: "carb",
    question: "And the carb situation?",
    options: [
      "rice",
      "pasta",
      "potatoes",
      "bread & wraps",
      "grains (bulgur, freekeh…)",
      "low-carb",
      "surprise me",
    ],
  },
  {
    key: "time",
    question: "How much time do you have?",
    options: ["under 20 min", "under 45 min", "we can take our time"],
  },
];

const LOADING_LINES = [
  "Flipping through flavor pairings…",
  "Tasting three different directions…",
  "Arguing with the spice drawer…",
  "Plating up the ideas…",
];

export default function IdeasWizard({ pantry }: { pantry: string[] }) {
  const router = useRouter();
  const [answers, setAnswers] = useState<Partial<Record<StepKey, string>>>({});
  const [stepIndex, setStepIndex] = useState(0);
  const [cuisine, setCuisine] = useState("");
  const [notes, setNotes] = useState("");
  const [usePantry, setUsePantry] = useState(pantry.length > 0);
  const [phase, setPhase] = useState<"asking" | "extras" | "loading" | "results">("asking");
  const [suggestions, setSuggestions] = useState<AiRecipeDraft[]>([]);
  const [seenTitles, setSeenTitles] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loadingLine, setLoadingLine] = useState(0);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [stepIndex, phase, suggestions.length]);

  useEffect(() => {
    if (phase !== "loading") return;
    const id = setInterval(() => setLoadingLine((n) => (n + 1) % LOADING_LINES.length), 1800);
    return () => clearInterval(id);
  }, [phase]);

  function answer(key: StepKey, value: string) {
    setAnswers((a) => ({ ...a, [key]: value }));
    if (stepIndex + 1 < STEPS.length) setStepIndex(stepIndex + 1);
    else setPhase("extras");
  }

  function editAnswer(index: number) {
    setStepIndex(index);
    setPhase("asking");
    setSuggestions([]);
    setError(null);
  }

  async function generate(avoid: string[] = []) {
    setPhase("loading");
    setError(null);
    try {
      const res = await fetch("/api/ai/suggest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mealType: answers.mealType,
          protein: answers.protein,
          carb: answers.carb,
          time: answers.time,
          cuisine,
          notes,
          pantry: usePantry ? pantry : [],
          avoidTitles: avoid,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Something went wrong");
      setSuggestions(data.suggestions);
      setSeenTitles((t) => [...t, ...data.suggestions.map((s: AiRecipeDraft) => s.title)].slice(-12));
      setPhase("results");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
      setPhase("extras");
    }
  }

  function addToBook(draft: AiRecipeDraft) {
    storeDraft(draft);
    router.push("/recipes/new?from=ideas");
  }

  function restart() {
    setAnswers({});
    setStepIndex(0);
    setCuisine("");
    setNotes("");
    setSuggestions([]);
    setSeenTitles([]);
    setError(null);
    setPhase("asking");
  }

  const answeredSteps = STEPS.filter((s) => answers[s.key] !== undefined);

  return (
    <div className="mx-auto max-w-2xl space-y-4 pb-8">
      {/* conversation so far */}
      {answeredSteps.map((s, i) => (
        <div key={s.key} className="space-y-2">
          <ChefBubble>{s.question}</ChefBubble>
          {(phase !== "asking" || i < stepIndex) && (
            <div className="flex justify-end">
              <button
                onClick={() => editAnswer(i)}
                className="group flex items-center gap-2 rounded-2xl rounded-br-md bg-terracotta px-4 py-2 text-sm font-medium text-cream shadow-warm transition-transform active:scale-95"
                title="Change answer"
              >
                {answers[s.key]}
                <IconPencil size={12} className="opacity-0 transition-opacity group-hover:opacity-70" />
              </button>
            </div>
          )}
        </div>
      ))}

      {/* current question */}
      {phase === "asking" && (
        <div className="rise space-y-3">
          <ChefBubble>{STEPS[stepIndex].question}</ChefBubble>
          <div className="flex flex-wrap justify-end gap-2">
            {STEPS[stepIndex].options.map((opt) => (
              <button
                key={opt}
                onClick={() => answer(STEPS[stepIndex].key, opt)}
                className="rounded-full border border-line bg-cream px-4 py-2.5 text-sm font-medium text-ink transition-all duration-150 hover:border-terracotta hover:text-terracotta active:scale-95"
              >
                {opt}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* extras + generate */}
      {(phase === "extras" || phase === "loading") && (
        <div className="rise space-y-3">
          <ChefBubble>
            Last thing — any particular mood? Cuisine, cravings, what to avoid… or just hit the
            button.
          </ChefBubble>
          <div className="card space-y-4 p-5">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="label">Cuisine mood (optional)</label>
                <input
                  className="input"
                  placeholder="Levantine, Italian, anything…"
                  value={cuisine}
                  onChange={(e) => setCuisine(e.target.value)}
                  disabled={phase === "loading"}
                />
              </div>
              <div>
                <label className="label">Notes (optional)</label>
                <input
                  className="input"
                  placeholder="extra spicy · no cilantro · high protein"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  disabled={phase === "loading"}
                />
              </div>
            </div>

            {pantry.length > 0 && (
              <button
                className="flex w-full items-center gap-3 rounded-xl border border-line-soft bg-paper px-4 py-3 text-left transition-colors hover:border-olive"
                onClick={() => setUsePantry(!usePantry)}
                disabled={phase === "loading"}
              >
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 transition-all ${
                    usePantry ? "border-olive bg-olive" : "border-line bg-cream"
                  }`}
                >
                  {usePantry && <IconCheck size={12} className="text-cream" strokeWidth={3} />}
                </span>
                <span className="text-sm">
                  Cook from my pantry
                  <span className="block text-xs text-ink-faint">
                    favors your {pantry.length} on-hand ingredient{pantry.length === 1 ? "" : "s"}
                  </span>
                </span>
              </button>
            )}

            {error && (
              <p className="rounded-xl bg-terracotta-wash px-3.5 py-2.5 text-sm text-terracotta-deep">
                {error}
              </p>
            )}

            <button
              className="btn-primary w-full !py-3.5"
              onClick={() => generate()}
              disabled={phase === "loading"}
            >
              <IconSparkle size={17} />
              {phase === "loading" ? LOADING_LINES[loadingLine] : "Suggest three dishes"}
            </button>
          </div>
        </div>
      )}

      {/* results */}
      {phase === "results" && (
        <div className="space-y-4">
          <ChefBubble>
            Three ideas, three different directions. Add one to the book — I'll fill the editor for
            you — or send them back.
          </ChefBubble>
          {suggestions.map((s, i) => (
            <SuggestionCard key={`${s.title}-${i}`} draft={s} index={i} onAdd={() => addToBook(s)} />
          ))}
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <button className="btn-ghost" onClick={() => generate(seenTitles)}>
              <IconSparkle size={15} /> Three more ideas
            </button>
            <button className="btn-ghost" onClick={restart}>
              <IconX size={15} /> Start over
            </button>
          </div>
        </div>
      )}

      <div ref={bottomRef} />
    </div>
  );
}

function ChefBubble({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-3">
      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-olive text-cream shadow-warm">
        <IconSparkle size={15} />
      </span>
      <p className="max-w-[85%] rounded-2xl rounded-tl-md border border-line-soft bg-cream px-4 py-2.5 text-[15px] leading-relaxed shadow-warm">
        {children}
      </p>
    </div>
  );
}

function SuggestionCard({
  draft,
  index,
  onAdd,
}: {
  draft: AiRecipeDraft;
  index: number;
  onAdd: () => void;
}) {
  const [showAll, setShowAll] = useState(false);
  const est = draft.estPerServing;
  const shown = showAll ? draft.ingredients : draft.ingredients.slice(0, 5);

  return (
    <article
      className="rise card overflow-hidden"
      style={{ animationDelay: `${index * 120}ms` }}
    >
      <div className="space-y-3 p-5">
        <div>
          <p className="eyebrow">{draft.cuisine || "chef's idea"}</p>
          <h3 className="mt-1 font-display text-2xl font-semibold leading-snug tracking-tight">
            {draft.title}
          </h3>
          <p className="mt-1.5 text-sm leading-relaxed text-ink-soft">{draft.description}</p>
        </div>

        <div className="flex flex-wrap gap-x-5 gap-y-1.5 text-sm">
          <span className="flex items-center gap-1.5 text-ink-soft">
            <IconClock size={14} className="text-terracotta" /> {draft.prepMin + draft.cookMin} min
          </span>
          <span className="flex items-center gap-1.5 text-ink-soft">
            <IconUsers size={14} className="text-terracotta" /> serves {draft.servings}
          </span>
          {est?.calories != null && (
            <span className="flex items-center gap-1.5 text-ink-soft">
              <IconFlame size={14} className="text-terracotta" /> ~{est.calories} kcal
              {est.protein != null && ` · ${est.protein} g protein`}
            </span>
          )}
        </div>

        <ul className="flex flex-wrap gap-1.5 text-xs">
          {shown.map((ing, i) => (
            <li key={i} className="chip !py-0.5 capitalize">
              {ing.name}
            </li>
          ))}
          {draft.ingredients.length > 5 && !showAll && (
            <li>
              <button className="chip-terracotta !py-0.5" onClick={() => setShowAll(true)}>
                +{draft.ingredients.length - 5} more
              </button>
            </li>
          )}
        </ul>

        {draft.whyItFits && (
          <p className="border-l-2 border-apricot pl-3 font-display text-sm italic text-ink-soft">
            {draft.whyItFits}
          </p>
        )}
      </div>

      <div className="border-t border-line-soft bg-paper-deep/40 px-5 py-3">
        <button className="btn-primary w-full sm:w-auto" onClick={onAdd}>
          Add to the book →
        </button>
        <p className="mt-2 text-[11px] text-ink-faint">
          Opens in the editor for review — exact USDA nutrition is matched when you save.
        </p>
      </div>
    </article>
  );
}
