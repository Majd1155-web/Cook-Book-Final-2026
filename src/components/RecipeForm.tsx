"use client";

/** The full recipe editor — used for both create and edit. */
import Image from "next/image";
import { useEffect, useRef, useState, useTransition } from "react";
import { saveRecipe, type RecipeInput } from "@/lib/actions";
import type { AiRecipeDraft } from "@/lib/ai";
import { takeDraft } from "@/lib/draft";
import { UNITS } from "@/lib/units";
import {
  IconArrowDown,
  IconArrowUp,
  IconCamera,
  IconPlus,
  IconSparkle,
  IconX,
} from "./Icons";

interface IngredientRow {
  key: number;
  quantity: string;
  unit: string;
  name: string;
  note: string;
}

export interface RecipeFormInitial {
  id: string;
  title: string;
  description: string;
  cuisine: string;
  servings: number;
  prepMin: number;
  cookMin: number;
  imageUrl: string | null;
  tags: string[];
  steps: string[];
  ingredients: { quantity: number; unit: string; name: string; note: string }[];
}

let keyCounter = 1000;

export default function RecipeForm({
  initial,
  allTags,
  allCuisines,
  allIngredients,
}: {
  initial?: RecipeFormInitial;
  allTags: string[];
  allCuisines: string[];
  allIngredients: string[];
}) {
  const [title, setTitle] = useState(initial?.title ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [cuisine, setCuisine] = useState(initial?.cuisine ?? "");
  const [servings, setServings] = useState<number | "">(initial?.servings ?? 4);
  const [prepMin, setPrepMin] = useState<number | "">(initial?.prepMin ?? 0);
  const [cookMin, setCookMin] = useState<number | "">(initial?.cookMin ?? 0);
  const [imageUrl, setImageUrl] = useState<string | null>(initial?.imageUrl ?? null);
  const [tags, setTags] = useState<string[]>(initial?.tags ?? []);
  const [tagInput, setTagInput] = useState("");
  const [steps, setSteps] = useState<string[]>(initial?.steps ?? [""]);
  const [rows, setRows] = useState<IngredientRow[]>(
    initial?.ingredients.map((i, idx) => ({
      key: idx,
      quantity: String(i.quantity),
      unit: i.unit,
      name: i.name,
      note: i.note,
    })) ?? [{ key: 0, quantity: "", unit: "g", name: "", note: "" }]
  );
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [pending, startTransition] = useTransition();
  const fileRef = useRef<HTMLInputElement>(null);

  /* ── AI drafts (Ideas wizard / URL import) ── */
  const [banner, setBanner] = useState<string | null>(null);
  const [importUrl, setImportUrl] = useState("");
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);

  function applyDraft(d: AiRecipeDraft, message: string) {
    setTitle(d.title);
    setDescription(d.description);
    setCuisine(d.cuisine);
    setServings(d.servings);
    setPrepMin(d.prepMin);
    setCookMin(d.cookMin);
    setTags(d.tags);
    setSteps(d.steps.length ? d.steps : [""]);
    setRows(
      d.ingredients.map((ing) => ({
        key: keyCounter++,
        quantity: String(ing.quantity),
        unit: ing.unit,
        name: ing.name,
        note: ing.note ?? "",
      }))
    );
    setBanner(message);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  useEffect(() => {
    if (initial) return;
    const d = takeDraft();
    if (d) applyDraft(d, "Loaded from Ideas — give it a once-over, tweak anything, then save.");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const shotRef = useRef<HTMLInputElement>(null);
  const [shotBusy, setShotBusy] = useState(false);

  async function importFromScreenshot(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setShotBusy(true);
    setImportError(null);
    try {
      const bitmap = await createImageBitmap(file);
      const scale = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(bitmap.width * scale);
      canvas.height = Math.round(bitmap.height * scale);
      canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const imageDataUrl = canvas.toDataURL("image/jpeg", 0.82);
      const res = await fetch("/api/ai/photo-import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageDataUrl }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Import failed");
      applyDraft(data.draft, "Read from your screenshot — check the quantities, then save.");
    } catch (err) {
      setImportError(err instanceof Error ? err.message : "Import failed");
    } finally {
      setShotBusy(false);
      if (shotRef.current) shotRef.current.value = "";
    }
  }

  async function importFromUrl() {
    const url = importUrl.trim();
    if (!url) return;
    setImporting(true);
    setImportError(null);
    try {
      const res = await fetch("/api/ai/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Import failed");
      applyDraft(data.draft, "Imported — check the quantities, then save.");
      setImportUrl("");
    } catch (e) {
      setImportError(e instanceof Error ? e.message : "Import failed");
    } finally {
      setImporting(false);
    }
  }

  /* ── helpers ── */

  function addTag(raw: string) {
    const t = raw.trim().toLowerCase().replace(/,/g, "");
    if (t && !tags.includes(t) && tags.length < 12) setTags([...tags, t]);
    setTagInput("");
  }

  function move<T>(arr: T[], from: number, to: number): T[] {
    if (to < 0 || to >= arr.length) return arr;
    const copy = [...arr];
    const [item] = copy.splice(from, 1);
    copy.splice(to, 0, item);
    return copy;
  }

  async function onPickFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/upload", { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Upload failed");
      setImageUrl(data.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  function submit() {
    setError(null);
    if (servings === "" || Number(servings) < 1) {
      setError("Set how many servings this makes.");
      return;
    }
    const input: RecipeInput = {
      id: initial?.id,
      title,
      description,
      cuisine,
      servings: Number(servings),
      prepMin: prepMin === "" ? 0 : Number(prepMin),
      cookMin: cookMin === "" ? 0 : Number(cookMin),
      imageUrl,
      tags,
      steps: steps.map((s) => s.trim()).filter(Boolean),
      ingredients: rows
        .filter((r) => r.name.trim())
        .map((r) => ({
          quantity: Number(r.quantity),
          unit: r.unit,
          name: r.name,
          note: r.note,
        })),
    };
    if (input.ingredients.some((i) => !i.quantity || Number.isNaN(i.quantity) || i.quantity <= 0)) {
      setError("Every ingredient needs a positive quantity.");
      return;
    }
    startTransition(async () => {
      const res = await saveRecipe(input);
      if (res?.error) setError(res.error);
    });
  }

  const inputCls = "input";

  return (
    <div className="mx-auto max-w-3xl space-y-10">
      {/* URL import (new recipes only) */}
      {!initial && (
        <section data-tour="import-anywhere" className="card space-y-2 p-4">
          <p className="eyebrow flex items-center gap-1.5">
            <IconSparkle size={13} /> Import from anywhere
          </p>
          <div className="flex gap-2">
            <input
              className="input flex-1"
              type="url"
              placeholder="Paste an Instagram reel, TikTok, YouTube, or recipe URL"
              value={importUrl}
              onChange={(e) => setImportUrl(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && importFromUrl()}
              disabled={importing}
            />
            <button
              className="btn-primary shrink-0 !px-4"
              onClick={importFromUrl}
              disabled={importing || !importUrl.trim()}
            >
              {importing ? "Reading…" : "Import"}
            </button>
          </div>
          <div className="flex items-center gap-2 text-xs text-ink-faint">
            <span>or</span>
            <button
              className="font-semibold text-terracotta hover:underline disabled:opacity-50"
              onClick={() => shotRef.current?.click()}
              disabled={shotBusy || importing}
            >
              {shotBusy ? "Reading screenshot…" : "import from a screenshot"}
            </button>
            <span className="hidden sm:inline">— recipe caption, cookbook page, even just the dish</span>
          </div>
          <input ref={shotRef} type="file" accept="image/*" hidden onChange={importFromScreenshot} />
          {importError && <p className="text-sm text-terracotta-deep">{importError}</p>}
        </section>
      )}

      {banner && (
        <div className="rise flex items-center justify-between gap-3 rounded-soft border border-olive/40 bg-olive-wash px-4 py-3">
          <p className="flex items-center gap-2 text-sm text-olive-deep">
            <IconSparkle size={15} /> {banner}
          </p>
          <button className="text-olive-deep/60 hover:text-olive-deep" onClick={() => setBanner(null)}>
            <IconX size={14} />
          </button>
        </div>
      )}

      {/* basics */}
      <section className="space-y-5">
        <div>
          <label className="label">Title</label>
          <input
            className={`${inputCls} !font-display !text-2xl !font-semibold`}
            placeholder="Charred lemon & za'atar chicken"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </div>
        <div>
          <label className="label">Description</label>
          <textarea
            className={`${inputCls} resize-y`}
            rows={2}
            placeholder="A line or two about why this one's in the book."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>

        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div>
            <label className="label">Cuisine</label>
            <input
              className={inputCls}
              list="cuisines"
              placeholder="Levantine"
              value={cuisine}
              onChange={(e) => setCuisine(e.target.value)}
            />
            <datalist id="cuisines">
              {allCuisines.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </div>
          <div>
            <label className="label">Servings</label>
            <input
              type="number"
              min={1}
              max={64}
              className={inputCls}
              value={servings}
              onChange={(e) => setServings(e.target.value === "" ? "" : Number(e.target.value))}
            />
          </div>
          <div>
            <label className="label">Prep (min)</label>
            <input
              type="number"
              min={0}
              className={inputCls}
              value={prepMin}
              onChange={(e) => setPrepMin(e.target.value === "" ? "" : Number(e.target.value))}
            />
          </div>
          <div>
            <label className="label">Cook (min)</label>
            <input
              type="number"
              min={0}
              className={inputCls}
              value={cookMin}
              onChange={(e) => setCookMin(e.target.value === "" ? "" : Number(e.target.value))}
            />
          </div>
        </div>

        {/* photo */}
        <div>
          <label className="label">Photo</label>
          {imageUrl ? (
            <div className="relative aspect-[5/3] w-full max-w-md overflow-hidden rounded-soft shadow-warm">
              <Image src={imageUrl} alt="Recipe photo" fill className="object-cover" sizes="448px" />
              <button
                className="absolute right-2 top-2 rounded-full bg-ink/70 p-1.5 text-cream transition-transform hover:scale-110"
                onClick={() => setImageUrl(null)}
                title="Remove photo"
              >
                <IconX size={14} />
              </button>
            </div>
          ) : (
            <button
              className="flex aspect-[5/2] w-full max-w-md flex-col items-center justify-center gap-2 rounded-soft border-2 border-dashed border-line text-ink-faint transition-colors hover:border-terracotta hover:text-terracotta"
              onClick={() => fileRef.current?.click()}
              disabled={uploading}
            >
              <IconCamera size={26} />
              <span className="text-sm font-medium">{uploading ? "Uploading…" : "Add a hero photo"}</span>
            </button>
          )}
          <input ref={fileRef} type="file" accept="image/*" hidden onChange={onPickFile} />
        </div>

        {/* tags */}
        <div>
          <label className="label">Tags</label>
          <div className="flex flex-wrap items-center gap-2">
            {tags.map((t) => (
              <button key={t} className="chip hover:bg-terracotta-wash hover:text-terracotta-deep" onClick={() => setTags(tags.filter((x) => x !== t))}>
                {t} <IconX size={11} />
              </button>
            ))}
            <input
              className="input !w-44 !py-1.5 !text-sm"
              list="tag-options"
              placeholder="add tag ↵"
              value={tagInput}
              onChange={(e) => {
                if (e.target.value.endsWith(",")) addTag(e.target.value);
                else setTagInput(e.target.value);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addTag(tagInput);
                }
              }}
              onBlur={() => tagInput && addTag(tagInput)}
            />
            <datalist id="tag-options">
              {allTags.filter((t) => !tags.includes(t)).map((t) => (
                <option key={t} value={t} />
              ))}
            </datalist>
          </div>
        </div>
      </section>

      {/* ingredients */}
      <section data-tour="editor-ingredients">
        <div className="mb-1 flex items-baseline justify-between">
          <h2 className="font-display text-2xl font-semibold tracking-tight">Ingredients</h2>
          <p className="text-xs text-ink-faint">Weigh in grams when you can — nutrition stays precise.</p>
        </div>
        <div className="space-y-2">
          {rows.map((row, i) => (
            <div
              key={row.key}
              className="rounded-xl border border-line-soft bg-cream/60 p-2 sm:rounded-none sm:border-0 sm:bg-transparent sm:p-0"
            >
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={0}
                  step="any"
                  placeholder="220"
                  className="input !w-20 !px-2.5 text-right tabular-nums"
                  value={row.quantity}
                  onChange={(e) =>
                    setRows(rows.map((r) => (r.key === row.key ? { ...r, quantity: e.target.value } : r)))
                  }
                />
                <select
                  className="input !w-[92px] !px-2"
                  value={row.unit}
                  onChange={(e) =>
                    setRows(rows.map((r) => (r.key === row.key ? { ...r, unit: e.target.value } : r)))
                  }
                >
                  {UNITS.map((u) => (
                    <option key={u.key} value={u.key}>
                      {u.label}
                    </option>
                  ))}
                </select>
                <input
                  placeholder="chicken thigh"
                  list="ingredient-names"
                  className="input min-w-0 flex-1"
                  value={row.name}
                  onChange={(e) =>
                    setRows(rows.map((r) => (r.key === row.key ? { ...r, name: e.target.value } : r)))
                  }
                />
                <input
                  placeholder="note"
                  className="input hidden !w-32 sm:block"
                  value={row.note}
                  onChange={(e) =>
                    setRows(rows.map((r) => (r.key === row.key ? { ...r, note: e.target.value } : r)))
                  }
                />
                <div className="flex shrink-0">
                  <button className="btn-icon !h-8 !w-7 !border-0" title="Move up" onClick={() => setRows(move(rows, i, i - 1))}>
                    <IconArrowUp size={14} />
                  </button>
                  <button className="btn-icon !h-8 !w-7 !border-0" title="Move down" onClick={() => setRows(move(rows, i, i + 1))}>
                    <IconArrowDown size={14} />
                  </button>
                  <button
                    className="btn-icon !h-8 !w-7 !border-0 hover:!text-terracotta-deep"
                    title="Remove"
                    onClick={() => setRows(rows.length > 1 ? rows.filter((r) => r.key !== row.key) : rows)}
                  >
                    <IconX size={14} />
                  </button>
                </div>
              </div>
              <input
                placeholder="note (optional) — e.g. finely chopped"
                className="input mt-1.5 w-full !py-1.5 !text-sm sm:hidden"
                value={row.note}
                onChange={(e) =>
                  setRows(rows.map((r) => (r.key === row.key ? { ...r, note: e.target.value } : r)))
                }
              />
            </div>
          ))}
        </div>
        <datalist id="ingredient-names">
          {allIngredients.map((n) => (
            <option key={n} value={n} />
          ))}
        </datalist>
        <button
          className="btn-ghost mt-3 !text-xs"
          onClick={() => setRows([...rows, { key: keyCounter++, quantity: "", unit: "g", name: "", note: "" }])}
        >
          <IconPlus size={13} /> Add ingredient
        </button>
      </section>

      {/* steps */}
      <section>
        <h2 className="mb-4 font-display text-2xl font-semibold tracking-tight">Method</h2>
        <div className="space-y-3">
          {steps.map((step, i) => (
            <div key={i} className="flex items-start gap-3">
              <span className="mt-2 w-8 shrink-0 text-right font-display text-2xl font-semibold italic text-terracotta/60">
                {i + 1}
              </span>
              <textarea
                className="input min-h-[64px] flex-1 resize-y"
                placeholder="What happens in this step?"
                value={step}
                rows={2}
                onChange={(e) => setSteps(steps.map((s, j) => (j === i ? e.target.value : s)))}
              />
              <div className="flex shrink-0 flex-col">
                <button className="btn-icon !h-7 !w-7 !border-0" title="Move up" onClick={() => setSteps(move(steps, i, i - 1))}>
                  <IconArrowUp size={13} />
                </button>
                <button className="btn-icon !h-7 !w-7 !border-0" title="Move down" onClick={() => setSteps(move(steps, i, i + 1))}>
                  <IconArrowDown size={13} />
                </button>
                <button
                  className="btn-icon !h-7 !w-7 !border-0 hover:!text-terracotta-deep"
                  title="Remove"
                  onClick={() => setSteps(steps.length > 1 ? steps.filter((_, j) => j !== i) : steps)}
                >
                  <IconX size={13} />
                </button>
              </div>
            </div>
          ))}
        </div>
        <button className="btn-ghost mt-3 !text-xs" onClick={() => setSteps([...steps, ""])}>
          <IconPlus size={13} /> Add step
        </button>
      </section>

      {/* submit */}
      <section className="sticky bottom-20 z-30 md:bottom-6">
        <div className="card flex items-center gap-4 p-4 shadow-warm-lg">
          {error && <p className="min-w-0 flex-1 text-sm text-terracotta-deep">{error}</p>}
          {!error && (
            <p className="min-w-0 flex-1 text-xs text-ink-faint">
              Saving matches every new ingredient against USDA FoodData Central.
            </p>
          )}
          <button className="btn-primary shrink-0 !px-7 !py-3" onClick={submit} disabled={pending || !title.trim()}>
            {pending ? "Saving & matching nutrition…" : initial ? "Save changes" : "Add to the book"}
          </button>
        </div>
      </section>
    </div>
  );
}
