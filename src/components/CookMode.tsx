"use client";

/**
 * Cook Mode: a fullscreen, phone-first step player.
 * - Screen wake lock (never sleeps mid-recipe)
 * - Swipe or tap between steps
 * - Timers auto-detected from step text ("simmer 20 min" → tap to start)
 * - Ingredient drawer with live servings scaling
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { formatQty } from "@/lib/format";
import { toDisplay, type UnitSystem } from "@/lib/units";
import {
  IconBasket,
  IconCheck,
  IconChevronLeft,
  IconChevronRight,
  IconClock,
  IconX,
} from "./Icons";

export interface CookLine {
  id: string;
  quantity: number;
  unit: string;
  name: string;
  note: string;
}

interface Timer {
  id: number;
  label: string;
  totalSec: number;
  endsAt: number;
  stepIndex: number;
  done: boolean;
}

/* find durations like "20 min", "1 hour", "45 minutes" in step text */
function findDurations(text: string): { label: string; seconds: number }[] {
  const out: { label: string; seconds: number }[] = [];
  const re = /(\d+)\s*(?:[-–]\s*(\d+)\s*)?(hours?|hrs?|minutes?|mins?|min\b)/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null && out.length < 3) {
    const n = parseInt(m[1], 10);
    const isHour = /^h/i.test(m[3]);
    const seconds = n * (isHour ? 3600 : 60);
    if (seconds >= 30 && seconds <= 12 * 3600) {
      out.push({ label: `${n} ${isHour ? (n === 1 ? "hour" : "hours") : "min"}`, seconds });
    }
  }
  return out;
}

function fmtClock(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  if (h) return `${h}:${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
  return `${m}:${String(r).padStart(2, "0")}`;
}

let timerId = 1;

export default function CookMode({
  recipeId,
  title,
  baseServings,
  steps,
  lines,
}: {
  recipeId: string;
  title: string;
  baseServings: number;
  steps: string[];
  lines: CookLine[];
}) {
  const router = useRouter();
  const [index, setIndex] = useState(0);
  const [timers, setTimers] = useState<Timer[]>([]);
  const [, forceTick] = useState(0);
  const [drawer, setDrawer] = useState(false);
  const [servings, setServings] = useState(baseServings);
  const [system, setSystem] = useState<UnitSystem>("metric");
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const touchX = useRef<number | null>(null);
  const audioCtx = useRef<AudioContext | null>(null);
  const finished = index >= steps.length;

  /* ── wake lock ── */
  useEffect(() => {
    let lock: any = null;
    let released = false;
    async function acquire() {
      try {
        lock = await (navigator as any).wakeLock?.request("screen");
      } catch {
        /* unsupported or denied — fine */
      }
    }
    acquire();
    const onVis = () => {
      if (document.visibilityState === "visible" && !released) acquire();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      released = true;
      document.removeEventListener("visibilitychange", onVis);
      lock?.release?.().catch(() => {});
    };
  }, []);

  /* ── timer ticking + alarm ── */
  const beep = useCallback(() => {
    try {
      audioCtx.current ??= new (window.AudioContext || (window as any).webkitAudioContext)();
      const ctx = audioCtx.current;
      for (let i = 0; i < 3; i++) {
        const t = ctx.currentTime + i * 0.5;
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.connect(g);
        g.connect(ctx.destination);
        o.frequency.value = 880;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.35, t + 0.04);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
        o.start(t);
        o.stop(t + 0.45);
      }
      (navigator as any).vibrate?.([300, 150, 300, 150, 500]);
    } catch {
      /* audio blocked — visual flash still happens */
    }
  }, []);

  useEffect(() => {
    if (!timers.some((t) => !t.done)) return;
    const id = setInterval(() => {
      const now = Date.now();
      setTimers((prev) => {
        let fired = false;
        const next = prev.map((t) => {
          if (!t.done && t.endsAt <= now) {
            fired = true;
            return { ...t, done: true };
          }
          return t;
        });
        if (fired) beep();
        return next;
      });
      forceTick((n) => n + 1);
    }, 500);
    return () => clearInterval(id);
  }, [timers, beep]);

  function startTimer(label: string, seconds: number) {
    setTimers((prev) => [
      ...prev,
      {
        id: timerId++,
        label,
        totalSec: seconds,
        endsAt: Date.now() + seconds * 1000,
        stepIndex: index,
        done: false,
      },
    ]);
  }

  /* ── navigation ── */
  const goto = useCallback(
    (i: number) => setIndex(Math.max(0, Math.min(steps.length, i))),
    [steps.length]
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") goto(index + 1);
      if (e.key === "ArrowLeft") goto(index - 1);
      if (e.key === "Escape") router.push(`/recipes/${recipeId}`);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [index, goto, router, recipeId]);

  const durations = useMemo(
    () => (finished ? [] : findDurations(steps[index] ?? "")),
    [steps, index, finished]
  );
  const factor = servings / Math.max(1, baseServings);
  const activeTimers = timers.filter((t) => !t.done || Date.now() - t.endsAt < 15000);

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-paper"
      onTouchStart={(e) => (touchX.current = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        if (touchX.current == null) return;
        const dx = e.changedTouches[0].clientX - touchX.current;
        if (Math.abs(dx) > 64) goto(index + (dx < 0 ? 1 : -1));
        touchX.current = null;
      }}
    >
      {/* header */}
      <header className="flex items-center gap-3 border-b border-line-soft px-4 py-3">
        <div className="min-w-0 flex-1">
          <p className="eyebrow">Cooking</p>
          <h1 className="truncate font-display text-lg font-semibold leading-tight">{title}</h1>
        </div>
        <button
          className="btn-icon"
          title="Ingredients"
          onClick={() => setDrawer(true)}
          aria-label="Show ingredients"
        >
          <IconBasket size={17} />
        </button>
        <Link href={`/recipes/${recipeId}`} className="btn-icon" title="Exit cook mode">
          <IconX size={17} />
        </Link>
      </header>

      {/* progress */}
      <div className="h-1 bg-paper-deep">
        <div
          className="h-full bg-terracotta transition-all duration-500"
          style={{ width: `${(Math.min(index, steps.length) / steps.length) * 100}%` }}
        />
      </div>

      {/* running timers */}
      {activeTimers.length > 0 && (
        <div className="no-scrollbar flex gap-2 overflow-x-auto border-b border-line-soft bg-cream/70 px-4 py-2">
          {activeTimers.map((t) => {
            const remaining = (t.endsAt - Date.now()) / 1000;
            return (
              <button
                key={t.id}
                onClick={() => setTimers((prev) => prev.filter((x) => x.id !== t.id))}
                title="Tap to dismiss"
                className={`flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold tabular-nums shadow-warm transition-colors ${
                  t.done
                    ? "animate-pulse bg-terracotta text-cream"
                    : "border border-olive/40 bg-olive-wash text-olive-deep"
                }`}
              >
                <IconClock size={13} />
                {t.done ? `${t.label} — done!` : fmtClock(remaining)}
                <span className="font-normal opacity-60">· step {t.stepIndex + 1}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* step body */}
      <main className="flex min-h-0 flex-1 flex-col justify-center overflow-y-auto px-6 py-8">
        {finished ? (
          <div className="rise mx-auto max-w-md space-y-6 text-center">
            <p className="font-display text-6xl italic text-terracotta">Fin.</p>
            <p className="text-lg text-ink-soft">
              {steps.length} steps down. Plate up, take the victory photo.
            </p>
            <Link href={`/recipes/${recipeId}?cooked=1`} className="btn-primary !px-8 !py-3.5">
              We made this →
            </Link>
          </div>
        ) : (
          <div key={index} className="rise mx-auto w-full max-w-2xl">
            <p className="eyebrow mb-4">
              Step {index + 1} of {steps.length}
            </p>
            <p className="font-display text-[26px] font-medium leading-snug tracking-tight sm:text-4xl sm:leading-snug">
              {steps[index]}
            </p>
            {durations.length > 0 && (
              <div className="mt-7 flex flex-wrap gap-2">
                {durations.map((d, i) => (
                  <button
                    key={i}
                    className="btn-ghost !border-olive/50 !text-olive-deep hover:!border-olive"
                    onClick={() => startTimer(d.label, d.seconds)}
                  >
                    <IconClock size={15} /> Start {d.label} timer
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </main>

      {/* footer nav */}
      {!finished && (
        <footer className="flex items-center gap-3 border-t border-line-soft px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <button
            className="btn-ghost !px-5 !py-3 disabled:opacity-30"
            onClick={() => goto(index - 1)}
            disabled={index === 0}
          >
            <IconChevronLeft size={16} /> Back
          </button>
          <div className="flex flex-1 justify-center gap-1.5">
            {steps.map((_, i) => (
              <button
                key={i}
                aria-label={`Step ${i + 1}`}
                onClick={() => goto(i)}
                className={`h-2 rounded-full transition-all duration-300 ${
                  i === index ? "w-6 bg-terracotta" : i < index ? "w-2 bg-terracotta/40" : "w-2 bg-line"
                }`}
              />
            ))}
          </div>
          <button className="btn-primary !px-6 !py-3" onClick={() => goto(index + 1)}>
            {index === steps.length - 1 ? "Finish" : "Next"} <IconChevronRight size={16} />
          </button>
        </footer>
      )}

      {/* ingredient drawer */}
      {drawer && (
        <div className="absolute inset-0 z-10 flex flex-col justify-end bg-ink/30 backdrop-blur-[2px]" onClick={() => setDrawer(false)}>
          <div
            className="rise max-h-[75%] overflow-y-auto rounded-t-3xl border-t border-line bg-cream p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-warm-lg"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 className="font-display text-xl font-semibold">Ingredients</h2>
              <div className="flex items-center gap-2">
                <div className="flex items-center rounded-full border border-line bg-paper">
                  <button className="h-8 w-8 text-ink-soft" onClick={() => setServings((s) => Math.max(1, s - 1))}>−</button>
                  <span key={servings} className="qty-pop w-7 text-center font-display font-semibold">{servings}</span>
                  <button className="h-8 w-8 text-ink-soft" onClick={() => setServings((s) => s + 1)}>+</button>
                </div>
                <button
                  className="rounded-full border border-line px-3 py-1.5 text-xs font-semibold text-ink-soft"
                  onClick={() => setSystem(system === "metric" ? "us" : "metric")}
                >
                  {system === "metric" ? "g · ml" : "oz · cups"}
                </button>
                <button className="btn-icon" onClick={() => setDrawer(false)}>
                  <IconX size={15} />
                </button>
              </div>
            </div>
            <ul className="divide-y divide-line-soft">
              {lines.map((line) => {
                const disp = toDisplay(line.quantity * factor, line.unit, system);
                const done = checked.has(line.id);
                return (
                  <li key={line.id}>
                    <button
                      className={`ing-row flex w-full items-start gap-3 py-2.5 text-left ${done ? "ing-done" : ""}`}
                      onClick={() =>
                        setChecked((prev) => {
                          const next = new Set(prev);
                          if (next.has(line.id)) next.delete(line.id);
                          else next.add(line.id);
                          return next;
                        })
                      }
                    >
                      <span className="ing-box">
                        {done && <IconCheck size={14} className="ing-check text-cream" strokeWidth={3} />}
                      </span>
                      <span className="ing-text text-[15px]">
                        <strong className="font-semibold tabular-nums">
                          {formatQty(disp.value, disp.fractional)}
                          {disp.unit !== "piece" ? ` ${disp.unit}` : ""}
                        </strong>{" "}
                        {line.name}
                        {line.note && <em className="text-ink-faint"> — {line.note}</em>}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
