"use client";

/**
 * The food diary: daily calorie/protein rings against your targets, meals
 * logged from the book or estimated by AI from a description/photo, and the
 * water tracker. Private per member.
 */
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { addDiaryFood, addDiaryRecipe, deleteDiaryEntry, setWaterGlasses } from "@/lib/actions";
import { ringProgress, sumDiaryDay, WATER_GOAL_GLASSES, type FoodEstimate } from "@/lib/diary";
import { IconCamera, IconChevronLeft, IconChevronRight, IconDrop, IconSparkle, IconTrash, IconX } from "./Icons";

const SLOTS = ["BREAKFAST", "LUNCH", "DINNER", "SNACK"] as const;
type SlotKey = (typeof SLOTS)[number];
const SLOT_LABEL: Record<SlotKey, string> = {
  BREAKFAST: "Breakfast",
  LUNCH: "Lunch",
  DINNER: "Dinner",
  SNACK: "Snacks",
};

export interface DiaryEntryData {
  id: string;
  slot: SlotKey;
  title: string;
  calories: number;
  protein: number;
  source: string;
  servings: number;
}

export default function DiaryDay({
  dateISO,
  todayISO,
  entries,
  glasses,
  targets,
  recipes,
}: {
  dateISO: string;
  todayISO: string;
  entries: DiaryEntryData[];
  glasses: number;
  targets: { calories: number; proteinG: number } | null;
  recipes: { id: string; title: string; servings: number }[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const totals = sumDiaryDay(entries as any);

  function nav(deltaDays: number) {
    const d = new Date(`${dateISO}T00:00:00.000Z`);
    d.setUTCDate(d.getUTCDate() + deltaDays);
    router.push(`/diary?d=${d.toISOString().slice(0, 10)}`);
  }

  const dayLabel = new Date(`${dateISO}T12:00:00.000Z`).toLocaleDateString("en-US", {
    weekday: "long",
    month: "short",
    day: "numeric",
  });

  return (
    <div className="space-y-6">
      {/* date navigation */}
      <div className="flex items-center justify-center gap-3">
        <button className="btn-icon" onClick={() => nav(-1)} aria-label="Previous day">
          <IconChevronLeft size={16} />
        </button>
        <div className="text-center">
          <p className="font-display text-xl font-semibold">
            {dateISO === todayISO ? "Today" : dayLabel}
          </p>
          {dateISO !== todayISO && (
            <button className="text-xs font-medium text-terracotta hover:underline" onClick={() => router.push("/diary")}>
              back to today
            </button>
          )}
        </div>
        <button className="btn-icon" onClick={() => nav(1)} aria-label="Next day">
          <IconChevronRight size={16} />
        </button>
      </div>

      {/* rings + water */}
      <div className="card flex flex-col items-center gap-6 p-6 sm:flex-row sm:justify-around">
        <Rings
          calories={totals.calories}
          protein={totals.protein}
          calTarget={targets?.calories ?? null}
          proteinTarget={targets?.proteinG ?? null}
        />
        <div className="space-y-4 text-center sm:text-left">
          <div className="flex gap-5 text-sm tabular-nums">
            <span><strong>{Math.round(totals.carbs)}</strong> <span className="text-ink-faint">carbs g</span></span>
            <span><strong>{Math.round(totals.fat)}</strong> <span className="text-ink-faint">fat g</span></span>
            <span><strong>{Math.round(totals.fiber)}</strong> <span className="text-ink-faint">fiber g</span></span>
          </div>
          {!targets && (
            <p className="max-w-[240px] text-xs text-ink-faint">
              Set up your Health profile to see targets on the rings.
            </p>
          )}
          {/* water */}
          <div>
            <p className="label !mb-2 flex items-center gap-1.5">
              <IconDrop size={13} className="text-olive" /> Water · {glasses}/{WATER_GOAL_GLASSES} glasses
            </p>
            <div className="flex gap-1.5">
              {Array.from({ length: WATER_GOAL_GLASSES }).map((_, i) => (
                <button
                  key={i}
                  aria-label={`Set ${i + 1} glasses`}
                  onClick={() =>
                    startTransition(() => setWaterGlasses(dateISO, i + 1 === glasses ? i : i + 1))
                  }
                  className={`h-7 w-5 rounded-b-lg rounded-t-sm border transition-all duration-200 active:scale-90 ${
                    i < glasses ? "border-olive bg-olive/80" : "border-line bg-cream hover:border-olive"
                  }`}
                />
              ))}
            </div>
          </div>
        </div>
      </div>

      <AddEntry dateISO={dateISO} recipes={recipes} />

      {/* logged entries */}
      {SLOTS.map((slot) => {
        const slotEntries = entries.filter((e) => e.slot === slot);
        if (slotEntries.length === 0) return null;
        return (
          <section key={slot}>
            <p className="eyebrow mb-2">{SLOT_LABEL[slot]}</p>
            <ul className="card divide-y divide-line-soft px-4">
              {slotEntries.map((e) => (
                <li key={e.id} className="group flex items-center gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-medium">
                      {e.title}
                      {e.source === "RECIPE" && e.servings !== 1 && (
                        <span className="ml-1 text-xs text-ink-faint">× {e.servings}</span>
                      )}
                    </p>
                    <p className="text-xs text-ink-faint">
                      {e.source === "RECIPE" ? "from the book" : e.source === "MANUAL" ? "manual" : "AI estimate"}
                    </p>
                  </div>
                  <p className="shrink-0 text-sm tabular-nums text-ink-soft">
                    <strong>{Math.round(e.calories)}</strong> kcal · {Math.round(e.protein)} g protein
                  </p>
                  <button
                    className="text-ink-faint opacity-0 transition-all hover:text-terracotta group-hover:opacity-100"
                    title="Remove"
                    disabled={pending}
                    onClick={() => startTransition(() => deleteDiaryEntry(e.id))}
                  >
                    <IconTrash size={14} />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      {entries.length === 0 && (
        <p className="card px-6 py-10 text-center text-sm text-ink-faint">
          Nothing logged {dateISO === todayISO ? "yet today" : "this day"} — add your first meal above.
        </p>
      )}
    </div>
  );
}

/* ── concentric progress rings ── */
function Rings({
  calories,
  protein,
  calTarget,
  proteinTarget,
}: {
  calories: number;
  protein: number;
  calTarget: number | null;
  proteinTarget: number | null;
}) {
  const R1 = 62;
  const R2 = 46;
  const C1 = 2 * Math.PI * R1;
  const C2 = 2 * Math.PI * R2;
  const p1 = ringProgress(calories, calTarget);
  const p2 = ringProgress(protein, proteinTarget);
  const remaining = calTarget ? Math.round(calTarget - calories) : null;

  return (
    <div className="relative h-40 w-40">
      <svg viewBox="0 0 150 150" className="h-full w-full -rotate-90">
        <circle cx="75" cy="75" r={R1} fill="none" stroke="#F2E9D8" strokeWidth="10" />
        <circle
          cx="75" cy="75" r={R1} fill="none" stroke={p1 > 1 ? "#E8A05C" : "#BC4B26"} strokeWidth="10"
          strokeLinecap="round" strokeDasharray={C1} strokeDashoffset={C1 * (1 - Math.min(1, p1))}
          className="transition-all duration-700"
        />
        <circle cx="75" cy="75" r={R2} fill="none" stroke="#EDEEDF" strokeWidth="9" />
        <circle
          cx="75" cy="75" r={R2} fill="none" stroke="#6F7A4B" strokeWidth="9"
          strokeLinecap="round" strokeDasharray={C2} strokeDashoffset={C2 * (1 - Math.min(1, p2))}
          className="transition-all duration-700"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="font-display text-3xl font-semibold tabular-nums tracking-tight">
          {Math.round(calories)}
        </span>
        <span className="text-[10px] uppercase tracking-wider text-ink-faint">
          {remaining != null ? (remaining >= 0 ? `${remaining} kcal left` : `${-remaining} over`) : "kcal"}
        </span>
        <span className="mt-0.5 text-[10px] tabular-nums text-olive-deep">
          {Math.round(protein)} g protein
        </span>
      </div>
    </div>
  );
}

/* ── add flows: book / describe (AI) / manual ── */
function AddEntry({ dateISO, recipes }: { dateISO: string; recipes: { id: string; title: string; servings: number }[] }) {
  const [slot, setSlot] = useState<SlotKey>("LUNCH");
  const [tab, setTab] = useState<"book" | "ai" | "manual">(recipes.length ? "book" : "ai");
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  // book
  const [recipeId, setRecipeId] = useState("");
  const [servings, setServings] = useState<number | "">(1);
  // ai
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [estimate, setEstimate] = useState<FoodEstimate | null>(null);
  const shotRef = useRef<HTMLInputElement>(null);
  // manual
  const [mTitle, setMTitle] = useState("");
  const [mCal, setMCal] = useState<number | "">("");
  const [mProt, setMProt] = useState<number | "">("");

  async function estimateFrom(body: { text?: string; imageDataUrl?: string }) {
    setBusy(true);
    setError(null);
    setEstimate(null);
    try {
      const res = await fetch("/api/ai/foodlog", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Estimation failed");
      setEstimate(data.estimate);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Estimation failed");
    } finally {
      setBusy(false);
    }
  }

  async function onPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 1024 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    await estimateFrom({ imageDataUrl: canvas.toDataURL("image/jpeg", 0.8) });
    if (shotRef.current) shotRef.current.value = "";
  }

  function logEstimate() {
    if (!estimate) return;
    startTransition(async () => {
      const res = await addDiaryFood({
        dateISO,
        slot,
        title: estimate.title,
        calories: estimate.calories,
        protein: estimate.protein,
        carbs: estimate.carbs,
        fat: estimate.fat,
        fiber: estimate.fiber,
        source: "AI_TEXT",
      });
      if (res?.error) setError(res.error);
      else {
        setEstimate(null);
        setText("");
      }
    });
  }

  return (
    <div className="card space-y-4 p-5">
      <div className="no-scrollbar -mx-1 flex items-center gap-2 overflow-x-auto px-1 pb-1 sm:flex-wrap sm:overflow-visible">
        <p className="label !mb-0 mr-1 shrink-0">Log to</p>
        {SLOTS.map((s) => (
          <button
            key={s}
            onClick={() => setSlot(s)}
            className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition-all ${
              slot === s ? "bg-terracotta text-cream shadow-warm" : "border border-line text-ink-soft"
            }`}
          >
            {SLOT_LABEL[s]}
          </button>
        ))}
        <div className="ml-auto flex shrink-0 gap-1 text-xs font-semibold">
          {(["book", "ai", "manual"] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`rounded-full px-3 py-1.5 transition-colors ${
                tab === t ? "bg-olive text-cream" : "bg-paper-deep text-ink-soft"
              }`}
            >
              {t === "book" ? "From the book" : t === "ai" ? "Describe it" : "Manual"}
            </button>
          ))}
        </div>
      </div>

      {tab === "book" && (
        <div className="flex flex-wrap items-center gap-2">
          <select className="input min-w-0 flex-1" value={recipeId} onChange={(e) => setRecipeId(e.target.value)}>
            <option value="">Choose a recipe…</option>
            {recipes.map((r) => (
              <option key={r.id} value={r.id}>{r.title}</option>
            ))}
          </select>
          <input
            type="number" min={0.25} max={10} step={0.25}
            className="input !w-24 text-right tabular-nums" value={servings}
            onChange={(e) => setServings(e.target.value === "" ? "" : Number(e.target.value))}
            title="Servings eaten"
          />
          <span className="text-xs text-ink-faint">servings</span>
          <button
            className="btn-primary"
            disabled={!recipeId || servings === "" || pending}
            onClick={() =>
              startTransition(async () => {
                const res = await addDiaryRecipe(dateISO, slot, recipeId, Number(servings) || 1);
                if (res?.error) setError(res.error);
                else setRecipeId("");
              })
            }
          >
            Log it
          </button>
        </div>
      )}

      {tab === "ai" && (
        <div className="space-y-3">
          <div className="flex gap-2">
            <input
              className="input flex-1"
              placeholder="“2 fried eggs, toast with butter, black coffee”"
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && text.trim() && estimateFrom({ text })}
              disabled={busy}
            />
            <button className="btn-primary !px-4" disabled={busy || !text.trim()} onClick={() => estimateFrom({ text })}>
              <IconSparkle size={15} /> {busy ? "…" : "Estimate"}
            </button>
            <button className="btn-icon" title="Photo of your plate" onClick={() => shotRef.current?.click()} disabled={busy}>
              <IconCamera size={16} />
            </button>
            <input ref={shotRef} type="file" accept="image/*" capture="environment" hidden onChange={onPhoto} />
          </div>
          {estimate && (
            <div className="rise flex flex-wrap items-center gap-3 rounded-xl border border-olive/40 bg-olive-wash px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold">{estimate.title}</p>
                <p className="text-xs tabular-nums text-ink-soft">
                  {Math.round(estimate.calories)} kcal · {estimate.protein} g protein · {estimate.carbs} g carbs · {estimate.fat} g fat
                  {estimate.confidence < 0.5 && (
                    <span className="ml-1.5 text-terracotta-deep">low confidence — rough guess</span>
                  )}
                </p>
              </div>
              <button className="btn-primary !px-4 !py-2 !text-xs" onClick={logEstimate} disabled={pending}>
                Log it
              </button>
              <button className="btn-icon !h-8 !w-8" onClick={() => setEstimate(null)}>
                <IconX size={13} />
              </button>
            </div>
          )}
        </div>
      )}

      {tab === "manual" && (
        <div className="flex flex-wrap items-center gap-2">
          <input className="input min-w-0 flex-1" placeholder="What did you eat?" value={mTitle} maxLength={120} onChange={(e) => setMTitle(e.target.value)} />
          <input type="number" min={1} className="input !w-24 text-right" placeholder="kcal" value={mCal}
            onChange={(e) => setMCal(e.target.value === "" ? "" : Number(e.target.value))} />
          <input type="number" min={0} className="input !w-24 text-right" placeholder="protein g" value={mProt}
            onChange={(e) => setMProt(e.target.value === "" ? "" : Number(e.target.value))} />
          <button
            className="btn-primary"
            disabled={!mTitle.trim() || mCal === "" || pending}
            onClick={() =>
              startTransition(async () => {
                const res = await addDiaryFood({
                  dateISO, slot, title: mTitle,
                  calories: Number(mCal), protein: Number(mProt) || 0,
                  carbs: 0, fat: 0, fiber: 0, source: "MANUAL",
                });
                if (res?.error) setError(res.error);
                else { setMTitle(""); setMCal(""); setMProt(""); }
              })
            }
          >
            Log it
          </button>
        </div>
      )}

      {error && <p className="text-sm text-terracotta-deep">{error}</p>}
    </div>
  );
}
