"use client";

import { IconSparkle } from "./Icons";

/** Replays the guided tour from anywhere. */
export default function TourLauncher({ label = "Take the tour" }: { label?: string }) {
  return (
    <button
      className="btn-ghost"
      onClick={() => window.dispatchEvent(new CustomEvent("se:start-tour"))}
    >
      <IconSparkle size={15} /> {label}
    </button>
  );
}
