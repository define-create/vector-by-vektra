"use client";

import { ghostButton, primaryButton, sheetRow, warnBox } from "./ui";
import type { FoundPlayer } from "./usePlayerSearch";

export const matchesText = (n: number) => (n > 0 ? `${n} matches` : "No matches yet");

/** The explicit step before a new name becomes a Player: Players with a similar name are offered first. */
export default function ConfirmNewPlayer({
  name,
  similar,
  onPick,
  onAdd,
  onBack,
}: {
  name: string;
  similar: FoundPlayer[];
  onPick: (player: FoundPlayer) => void;
  onAdd: () => void;
  onBack: () => void;
}) {
  const lookAlikes = similar.filter((p) => !p.optOutPredictions);
  if (lookAlikes.length > 0) {
    return (
      <>
        <p className={warnBox}>Players with this name already exist — is one of them the person you mean?</p>
        {lookAlikes.map((p) => (
          <button key={p.id} type="button" className={sheetRow} onClick={() => onPick(p)}>
            <span className="truncate">{p.displayName}</span>
            <small className="text-sm font-medium text-(--em-sub)">{matchesText(p.matchCount)}</small>
          </button>
        ))}
        <button type="button" className={ghostButton} onClick={onAdd}>
          No, add &ldquo;{name}&rdquo; as a new Player
        </button>
      </>
    );
  }
  return (
    <>
      <p className={warnBox}>Add &ldquo;{name}&rdquo; as a new Player?</p>
      <button type="button" className={primaryButton} onClick={onAdd}>
        Add new Player
      </button>
      <button type="button" className={ghostButton} onClick={onBack}>
        Back
      </button>
    </>
  );
}
