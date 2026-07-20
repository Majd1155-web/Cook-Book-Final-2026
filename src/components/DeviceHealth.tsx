"use client";

/**
 * DEVICE HEALTH — mobile-build skeleton (NEXT_PUBLIC_APP_PLATFORM=MOBILE).
 * Shows the two capability tiers and lights up once the Capacitor bridge
 * starts posting daily aggregates to /api/device/sync.
 */
import { useEffect, useState } from "react";
import { getHealthProvider } from "@/lib/device/provider";
import { PHONE_METRICS, WATCH_METRICS, type DeviceMetricKind } from "@/lib/device/types";
import { IconHeart, IconWatch } from "./Icons";

const KIND_META: Record<DeviceMetricKind, { label: string; unit: string }> = {
  STEPS: { label: "Steps", unit: "" },
  DISTANCE_M: { label: "Distance", unit: "km" },
  ACTIVE_KCAL: { label: "Active energy", unit: "kcal" },
  SLEEP_MIN: { label: "Sleep", unit: "h" },
  HEART_RATE_AVG: { label: "Avg heart rate", unit: "bpm" },
  HEART_RATE_RESTING: { label: "Resting heart rate", unit: "bpm" },
  WORKOUT_MIN: { label: "Workout time", unit: "min" },
};

function fmt(kind: DeviceMetricKind, value: number): string {
  if (kind === "DISTANCE_M") return (value / 1000).toFixed(1);
  if (kind === "SLEEP_MIN") return (value / 60).toFixed(1);
  return String(Math.round(value));
}

export default function DeviceHealth({
  todayMetrics,
}: {
  todayMetrics: { kind: DeviceMetricKind; value: number; source: string }[];
}) {
  const [available, setAvailable] = useState(false);
  const [hasWatch, setHasWatch] = useState(false);

  useEffect(() => {
    const provider = getHealthProvider();
    provider.isAvailable().then(setAvailable);
    provider.hasWatch().then(setHasWatch);
  }, []);

  const byKind = new Map(todayMetrics.map((m) => [m.kind, m]));

  const Tier = ({ title, icon, kinds, locked, lockNote }: {
    title: string;
    icon: React.ReactNode;
    kinds: DeviceMetricKind[];
    locked: boolean;
    lockNote: string;
  }) => (
    <div className="card p-5">
      <p className="eyebrow flex items-center gap-1.5">{icon} {title}</p>
      <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {kinds.map((kind) => {
          const m = byKind.get(kind);
          return (
            <div key={kind} className={m ? "" : "opacity-50"}>
              <p className="font-display text-2xl font-semibold tabular-nums">
                {m ? fmt(kind, m.value) : "—"}
                {m && KIND_META[kind].unit && (
                  <span className="ml-1 text-xs font-normal text-ink-faint">{KIND_META[kind].unit}</span>
                )}
              </p>
              <p className="text-[10px] uppercase tracking-wider text-ink-faint">{KIND_META[kind].label}</p>
            </div>
          );
        })}
      </div>
      {locked && (
        <p className="mt-3 rounded-xl bg-paper-deep/60 px-3 py-2 text-xs text-ink-soft">{lockNote}</p>
      )}
    </div>
  );

  return (
    <div className="space-y-4">
      <Tier
        title="From your phone"
        icon={<IconHeart size={13} />}
        kinds={PHONE_METRICS}
        locked={!available}
        lockNote="Connects automatically in the mobile app — steps, distance, active energy, and sleep come straight from the phone's sensors, no wearable needed."
      />
      <Tier
        title="From your watch"
        icon={<IconWatch size={13} />}
        kinds={WATCH_METRICS}
        locked={!available || !hasWatch}
        lockNote={
          available
            ? "Pair an Apple Watch or Galaxy Watch to unlock heart-rate and workout tracking."
            : "Heart rate, resting heart rate, and workouts arrive when the mobile app connects to an Apple Watch or Galaxy Watch."
        }
      />
      <p className="text-[11px] text-ink-faint">
        Preview of the mobile build — implementation plan in UPCOMING_FEATURES_README.md.
      </p>
    </div>
  );
}
