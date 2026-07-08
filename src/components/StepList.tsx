"use client";

import { useState } from "react";

export default function StepList({ steps }: { steps: { id: string; text: string }[] }) {
  const [done, setDone] = useState<Set<string>>(new Set());

  function toggle(id: string) {
    setDone((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <ol className="space-y-2">
      {steps.map((step, i) => {
        const isDone = done.has(step.id);
        return (
          <li key={step.id}>
            <button
              onClick={() => toggle(step.id)}
              className={`group flex w-full items-start gap-5 rounded-soft border p-5 text-left transition-all duration-300 ${
                isDone
                  ? "border-line-soft bg-paper-deep/40 opacity-55"
                  : "border-transparent hover:border-line-soft hover:bg-cream"
              }`}
            >
              <span
                className={`font-display text-4xl font-semibold italic leading-none transition-colors ${
                  isDone ? "text-ink-faint line-through" : "text-terracotta/60 group-hover:text-terracotta"
                }`}
              >
                {i + 1}
              </span>
              <p
                className={`pt-1 text-[15px] leading-relaxed transition-all ${
                  isDone ? "text-ink-faint" : "text-ink"
                }`}
              >
                {step.text}
              </p>
            </button>
          </li>
        );
      })}
    </ol>
  );
}
