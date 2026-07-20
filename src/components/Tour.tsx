"use client";

/**
 * The guided journey: a spotlight tour that walks through every screen.
 * - Navigates between pages itself and waits for each target to render
 * - Spotlight + tooltip animate smoothly between targets (450ms ease)
 * - Steps whose target never appears are skipped gracefully
 * - Offered automatically on first visit; replayable via the
 *   "se:start-tour" window event (see TourLauncher)
 */
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { isMobileApp } from "@/lib/platform";
import { TOUR_STEPS, TOUR_VERSION } from "@/lib/tourSteps";

const STEPS = TOUR_STEPS.filter((s) => !s.mobileOnly || isMobileApp());
import { IconChevronLeft, IconChevronRight, IconSparkle, IconX } from "./Icons";

interface Rect {
  top: number;
  left: number;
  width: number;
  height: number;
}

const PAD = 10; // spotlight breathing room around the target

export default function Tour() {
  const router = useRouter();
  const pathname = usePathname();
  const [welcome, setWelcome] = useState(false);
  const [active, setActive] = useState(false);
  const [index, setIndex] = useState(0);
  const [rect, setRect] = useState<Rect | null>(null);
  const [ready, setReady] = useState(false);
  const targetEl = useRef<HTMLElement | null>(null);
  const pollTimer = useRef<ReturnType<typeof setTimeout>>();
  const tooltipRef = useRef<HTMLDivElement>(null);
  const [tooltipH, setTooltipH] = useState(220);

  const step = STEPS[index];
  const isLast = index === STEPS.length - 1;

  /* ── first-visit offer ── */
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (localStorage.getItem(TOUR_VERSION)) return;
    if (pathname !== "/") return;
    const t = setTimeout(() => setWelcome(true), 1200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ── external replay trigger ── */
  useEffect(() => {
    const start = () => {
      setWelcome(false);
      setIndex(0);
      setActive(true);
    };
    window.addEventListener("se:start-tour", start);
    return () => window.removeEventListener("se:start-tour", start);
  }, []);

  const finish = useCallback((how: "done" | "skipped") => {
    setActive(false);
    setWelcome(false);
    setRect(null);
    targetEl.current = null;
    try {
      localStorage.setItem(TOUR_VERSION, how);
    } catch {
      /* private mode */
    }
  }, []);

  const next = useCallback(() => {
    if (isLast) finish("done");
    else setIndex((i) => i + 1);
  }, [isLast, finish]);

  const back = useCallback(() => setIndex((i) => Math.max(0, i - 1)), []);

  /* ── keyboard ── */
  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") finish("skipped");
      if (e.key === "ArrowRight" || e.key === "Enter") next();
      if (e.key === "ArrowLeft") back();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, next, back, finish]);

  /* ── navigate to the step's page, then find its target ── */
  useEffect(() => {
    if (!active || !step) return;
    setReady(false);

    if (pathname !== step.route) {
      router.push(step.route);
      return; // re-runs when pathname updates
    }

    if (!step.target) {
      targetEl.current = null;
      setRect(null);
      setReady(true);
      return;
    }

    let tries = 0;
    const find = () => {
      const candidates = Array.from(
        document.querySelectorAll(`[data-tour="${step.target}"]`)
      ) as HTMLElement[];
      const el = candidates.find((c) => c.offsetWidth > 0 && c.offsetHeight > 0);
      if (el) {
        targetEl.current = el;
        el.scrollIntoView({ behavior: "smooth", block: "center" });
        // let the smooth scroll settle before measuring
        pollTimer.current = setTimeout(() => {
          measure();
          setReady(true);
        }, 380);
      } else if (tries++ < 27) {
        pollTimer.current = setTimeout(find, 150); // ~4s budget per page
      } else {
        // Target never rendered (viewport/empty state) — skip it politely.
        if (isLast) finish("done");
        else setIndex((i) => i + 1);
      }
    };
    find();
    return () => clearTimeout(pollTimer.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, index, pathname]);

  /* ── keep the spotlight glued to the target ── */
  const measure = useCallback(() => {
    const el = targetEl.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    setRect({ top: r.top, left: r.left, width: r.width, height: r.height });
  }, []);

  useEffect(() => {
    if (!active) return;
    let raf = 0;
    const onMove = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(measure);
    };
    window.addEventListener("resize", onMove);
    window.addEventListener("scroll", onMove, true);
    return () => {
      window.removeEventListener("resize", onMove);
      window.removeEventListener("scroll", onMove, true);
      cancelAnimationFrame(raf);
    };
  }, [active, measure]);

  /* ── measure tooltip height for placement ── */
  useEffect(() => {
    if (tooltipRef.current) setTooltipH(tooltipRef.current.offsetHeight);
  }, [ready, index]);

  /* ── welcome card ── */
  if (welcome && !active) {
    return (
      <div className="fixed inset-0 z-[90] flex items-end justify-center bg-ink/45 p-4 backdrop-blur-[2px] sm:items-center">
        <div className="rise card w-full max-w-sm p-6 text-center shadow-warm-lg">
          <span className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-terracotta text-cream shadow-warm">
            <IconSparkle size={22} />
          </span>
          <h2 className="font-display text-2xl font-semibold tracking-tight">
            First time here?
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-ink-soft">
            Take a two-minute tour — it walks through every screen, from AI recipe
            imports to your nutrition coach.
          </p>
          <div className="mt-5 flex flex-col gap-2">
            <button
              className="btn-primary w-full !py-3"
              onClick={() => {
                setWelcome(false);
                setIndex(0);
                setActive(true);
              }}
            >
              Show me around
            </button>
            <button
              className="btn-ghost w-full"
              onClick={() => finish("skipped")}
            >
              Maybe later
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!active || !step) return null;

  /* ── placement math ── */
  const vw = typeof window !== "undefined" ? window.innerWidth : 1200;
  const vh = typeof window !== "undefined" ? window.innerHeight : 800;
  const ttW = Math.min(360, vw - 24);
  const centered = !rect;

  let tooltipStyle: React.CSSProperties = {};
  if (rect) {
    const below = rect.top + rect.height + PAD + 14;
    const fitsBelow = below + tooltipH + 12 < vh;
    const above = rect.top - PAD - 14 - tooltipH;
    const top = fitsBelow ? below : Math.max(12, above);
    const left = Math.min(
      Math.max(12, rect.left + rect.width / 2 - ttW / 2),
      vw - ttW - 12
    );
    tooltipStyle = { top, left, width: ttW, maxHeight: vh - 24, overflowY: "auto" };
  }

  const card = (
    <>
      <div className="flex items-start justify-between gap-3">
        <p className="eyebrow">
          {index + 1} of {STEPS.length}
        </p>
        <button
          className="text-ink-faint transition-colors hover:text-terracotta"
          title="End tour"
          onClick={() => finish("skipped")}
        >
          <IconX size={15} />
        </button>
      </div>
      <h3 className="mt-1.5 font-display text-xl font-semibold leading-snug tracking-tight">
        {step.title}
      </h3>
      <p className="mt-2 text-sm leading-relaxed text-ink-soft">{step.body}</p>

      <div className="mt-4 flex items-center gap-2">
        <div className="flex min-w-0 flex-1 flex-wrap gap-1">
          {STEPS.map((_, i) => (
            <span
              key={i}
              className={`h-1.5 rounded-full transition-all duration-300 ${
                i === index
                  ? "w-4 bg-terracotta"
                  : i < index
                    ? "w-1.5 bg-terracotta/40"
                    : "w-1.5 bg-line"
              }`}
            />
          ))}
        </div>
        {index > 0 && (
          <button className="btn-icon !h-9 !w-9 shrink-0" title="Back" onClick={back}>
            <IconChevronLeft size={15} />
          </button>
        )}
        <button className="btn-primary shrink-0 !px-4 !py-2 !text-sm" onClick={next}>
          {isLast ? "Finish" : "Next"} {!isLast && <IconChevronRight size={14} />}
        </button>
      </div>
    </>
  );

  return (
    <div className="fixed inset-0 z-[90]" aria-live="polite">
      {/* dimmer / spotlight */}
      {rect ? (
        <div
          className="pointer-events-none absolute rounded-2xl transition-all duration-[450ms]"
          style={{
            top: rect.top - PAD,
            left: rect.left - PAD,
            width: rect.width + PAD * 2,
            height: rect.height + PAD * 2,
            boxShadow: "0 0 0 9999px rgba(44, 35, 28, 0.55)",
            transitionTimingFunction: "cubic-bezier(0.22, 1, 0.36, 1)",
          }}
        />
      ) : (
        <div className="absolute inset-0 bg-ink/55" />
      )}

      {/* click-catcher so the page underneath isn't interactive mid-tour */}
      <div className="absolute inset-0" onClick={next} />

      {/* tooltip — centered steps use a flex wrapper (no transforms, so the
          entrance animation can never push the card off-screen) */}
      {centered ? (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-4">
          <div
            ref={tooltipRef}
            key={index}
            className={`rise pointer-events-auto max-h-[85vh] w-full max-w-sm overflow-y-auto rounded-soft border border-line-soft bg-cream p-5 shadow-warm-lg transition-opacity duration-200 ${
              ready ? "opacity-100" : "opacity-0"
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            {card}
          </div>
        </div>
      ) : (
        <div
          ref={tooltipRef}
          key={index}
          className={`rise absolute rounded-soft border border-line-soft bg-cream p-5 shadow-warm-lg transition-opacity duration-200 ${
            ready ? "opacity-100" : "opacity-0"
          }`}
          style={tooltipStyle}
          onClick={(e) => e.stopPropagation()}
        >
          {card}
        </div>
      )}
    </div>
  );
}
