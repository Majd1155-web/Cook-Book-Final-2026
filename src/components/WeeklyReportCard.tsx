"use client";

/** The weekly AI report: a data-grounded review of the member's week. */
import { useState } from "react";
import { IconSparkle } from "./Icons";

export interface ReportData {
  content: string;
  weekStartISO: string;
  stats: Record<string, unknown>;
}

export default function WeeklyReportCard({ initial }: { initial: ReportData | null }) {
  const [report, setReport] = useState<ReportData | null>(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function generate() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/ai/report", { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Report failed");
      setReport(data.report);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Report failed");
    } finally {
      setBusy(false);
    }
  }

  const s = (report?.stats ?? {}) as any;
  const chips: [string, string][] = report
    ? ([
        s.daysLogged != null && ["days logged", String(s.daysLogged)],
        s.avgCalories != null && ["avg kcal", String(s.avgCalories)],
        s.avgProtein != null && ["avg protein", `${s.avgProtein} g`],
        s.calorieVsTargetPct != null && ["vs target", `${s.calorieVsTargetPct}%`],
        s.weightDeltaKg != null && ["weight", `${s.weightDeltaKg > 0 ? "+" : ""}${s.weightDeltaKg} kg`],
        s.avgWaterGlasses != null && ["water avg", `${s.avgWaterGlasses} glasses`],
        s.mealsCooked ? ["cooked", `${s.mealsCooked}×`] : null,
      ].filter(Boolean) as [string, string][])
    : [];

  return (
    <div className="card space-y-4 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="eyebrow">Week of {report?.weekStartISO ?? "…"}</p>
          <h3 className="font-display text-lg font-semibold">Your weekly report</h3>
        </div>
        <button className="btn-primary !px-4 !py-2 !text-sm" onClick={generate} disabled={busy}>
          <IconSparkle size={15} /> {busy ? "Reading your week…" : report ? "Refresh report" : "Write my report"}
        </button>
      </div>

      {error && <p className="text-sm text-terracotta-deep">{error}</p>}

      {report ? (
        <>
          <p className="whitespace-pre-wrap border-l-2 border-terracotta/40 pl-4 font-display text-[15px] italic leading-relaxed text-ink">
            {report.content}
          </p>
          {chips.length > 0 && (
            <div className="flex flex-wrap gap-2 border-t border-line-soft pt-3">
              {chips.map(([label, value]) => (
                <span key={label} className="chip !py-1 tabular-nums">
                  <strong>{value}</strong>&nbsp;{label}
                </span>
              ))}
            </div>
          )}
        </>
      ) : (
        <p className="text-sm text-ink-faint">
          Every number in the report comes from your real week — diary, weigh-ins, water, meal plan,
          and what the household cooked. Log a few days, then let it write.
        </p>
      )}
    </div>
  );
}
