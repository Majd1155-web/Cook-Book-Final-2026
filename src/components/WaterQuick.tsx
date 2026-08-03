"use client";

/** One-tap water logging for today — lives on the Health page. */
import { useOptimistic, useTransition } from "react";
import { setWaterGlasses } from "@/lib/actions";
import { WATER_GOAL_GLASSES } from "@/lib/diary";
import { IconDrop } from "./Icons";

export default function WaterQuick({ todayISO, glasses }: { todayISO: string; glasses: number }) {
  const [, startTransition] = useTransition();
  const [optimistic, setOptimistic] = useOptimistic(glasses);

  return (
    <div>
      <p className="label !mb-2 flex items-center gap-1.5">
        <IconDrop size={13} className="text-olive" /> Water today · {optimistic}/{WATER_GOAL_GLASSES}
      </p>
      <div className="flex gap-1.5">
        {Array.from({ length: WATER_GOAL_GLASSES }).map((_, i) => (
          <button
            key={i}
            aria-label={`Set ${i + 1} glasses`}
            onClick={() =>
              startTransition(async () => {
                const next = i + 1 === optimistic ? i : i + 1;
                setOptimistic(next);
                await setWaterGlasses(todayISO, next);
              })
            }
            className={`h-8 w-6 rounded-b-lg rounded-t-sm border transition-all duration-200 active:scale-90 ${
              i < optimistic ? "border-olive bg-olive/80" : "border-line bg-cream hover:border-olive"
            }`}
          />
        ))}
      </div>
    </div>
  );
}
