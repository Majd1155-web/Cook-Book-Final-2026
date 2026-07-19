"use client";

import { useState, useTransition } from "react";
import { saveHealthProfile, type HealthProfileInput } from "@/lib/actions";
import { ACTIVITY_LABELS, GOAL_LABELS } from "@/lib/health";
import { IconCheck } from "./Icons";

export interface ProfileValues {
  sex: "FEMALE" | "MALE";
  birthYear: number;
  heightCm: number;
  weightKg: number;
  activity: keyof typeof ACTIVITY_LABELS;
  goal: keyof typeof GOAL_LABELS;
}

/** While editing, number fields may be empty — never a forced 0. */
type DraftValues = Omit<ProfileValues, "birthYear" | "heightCm" | "weightKg"> & {
  birthYear: number | "";
  heightCm: number | "";
  weightKg: number | "";
};

const numOrEmpty = (raw: string): number | "" => (raw === "" ? "" : Number(raw));

export default function HealthProfileForm({ initial }: { initial: ProfileValues | null }) {
  const [open, setOpen] = useState(!initial);
  const [v, setV] = useState<DraftValues>(
    initial ?? {
      sex: "FEMALE",
      birthYear: 1995,
      heightCm: 170,
      weightKg: 70,
      activity: "LIGHT",
      goal: "MAINTAIN",
    }
  );
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, startTransition] = useTransition();

  function submit() {
    setError(null);
    if (v.birthYear === "" || v.heightCm === "" || v.weightKg === "") {
      setError("Fill in every field first.");
      return;
    }
    startTransition(async () => {
      const res = await saveHealthProfile(v as HealthProfileInput);
      if (res?.error) setError(res.error);
      else {
        setSaved(true);
        setOpen(false);
        setTimeout(() => setSaved(false), 2500);
      }
    });
  }

  if (!open) {
    return (
      <div className="flex items-center gap-3">
        {saved && (
          <span className="rise flex items-center gap-1 text-sm text-olive-deep">
            <IconCheck size={14} /> Saved
          </span>
        )}
        <button className="btn-ghost !text-xs" onClick={() => setOpen(true)}>
          Edit profile
        </button>
      </div>
    );
  }

  return (
    <div className="rise card space-y-4 p-5">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div>
          <label className="label">Sex</label>
          <select className="input" value={v.sex} onChange={(e) => setV({ ...v, sex: e.target.value as any })}>
            <option value="FEMALE">Female</option>
            <option value="MALE">Male</option>
          </select>
        </div>
        <div>
          <label className="label">Birth year</label>
          <input type="number" className="input" min={1920} max={2016} value={v.birthYear}
            onChange={(e) => setV({ ...v, birthYear: numOrEmpty(e.target.value) })} />
        </div>
        <div>
          <label className="label">Height (cm)</label>
          <input type="number" className="input" min={100} max={250} value={v.heightCm}
            onChange={(e) => setV({ ...v, heightCm: numOrEmpty(e.target.value) })} />
        </div>
        <div>
          <label className="label">Weight (kg)</label>
          <input type="number" className="input" min={30} max={300} step="0.5" value={v.weightKg}
            onChange={(e) => setV({ ...v, weightKg: numOrEmpty(e.target.value) })} />
        </div>
        <div className="col-span-2 sm:col-span-1">
          <label className="label">Activity</label>
          <select className="input" value={v.activity} onChange={(e) => setV({ ...v, activity: e.target.value as any })}>
            {Object.entries(ACTIVITY_LABELS).map(([k, label]) => (
              <option key={k} value={k}>{label}</option>
            ))}
          </select>
        </div>
        <div className="col-span-2 sm:col-span-1">
          <label className="label">Goal</label>
          <select className="input" value={v.goal} onChange={(e) => setV({ ...v, goal: e.target.value as any })}>
            {Object.entries(GOAL_LABELS).map(([k, label]) => (
              <option key={k} value={k}>{label}</option>
            ))}
          </select>
        </div>
      </div>
      {error && <p className="text-sm text-terracotta-deep">{error}</p>}
      <div className="flex gap-2">
        <button className="btn-primary" onClick={submit} disabled={pending}>
          {pending ? "Calculating…" : "Save & calculate targets"}
        </button>
        {initial && (
          <button className="btn-ghost" onClick={() => setOpen(false)}>Cancel</button>
        )}
      </div>
      <p className="text-[11px] text-ink-faint">
        Only you can see this — profiles are per person, not shared with your kitchen.
      </p>
    </div>
  );
}
