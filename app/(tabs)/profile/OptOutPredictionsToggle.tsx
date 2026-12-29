"use client";

import { useId, useState } from "react";
import { MetricInfoSheet } from "@/components/command/MetricInfoSheet";
import { Switch } from "@/components/Switch";

const PREDICTION_INFO = {
  label: "Match Projections",
  body: "When enabled, other players can include you in Matchup Projections to see win probabilities. If you turn this off, you will still appear in search results but cannot be added to others' projections. Your own Home screen projections are unaffected.",
};

interface Props {
  optOutPredictions: boolean;
}

export function OptOutPredictionsToggle({ optOutPredictions }: Props) {
  const [optedOut, setOptedOut] = useState(optOutPredictions);
  const [saving, setSaving] = useState(false);
  const labelId = useId();

  async function toggle() {
    const next = !optedOut;
    setOptedOut(next);
    setSaving(true);
    try {
      await fetch("/api/players/me/preferences", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ optOutPredictions: next }),
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex items-center gap-3">
      <span className="flex flex-1 items-center gap-2">
        <span id={labelId} className="text-sm text-zinc-200">
          Include me in projections
        </span>
        <MetricInfoSheet metric={PREDICTION_INFO} />
      </span>
      <Switch labelledBy={labelId} checked={!optedOut} onChange={toggle} disabled={saving} />
    </div>
  );
}
