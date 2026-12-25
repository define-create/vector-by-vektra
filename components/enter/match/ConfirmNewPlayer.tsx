"use client";

import { ghostButton, primaryButton, sheetRow, warnBox, warnTag } from "./ui";
import type { FoundPlayer } from "./usePlayerSearch";
import { lastPlayedText } from "@/lib/enter/review";
import { nameKey } from "@/lib/name-key";

export const matchesText = (n: number) => (n > 0 ? `${n} matches` : "No matches yet");

/**
 * What tells a Player apart (#80): their Matches; when another Player shown
 * has the same name, when they last played; and a merge review waiting for an
 * Admin.
 */
export function PlayerHint({ player, among }: { player: FoundPlayer; among: FoundPlayer[] }) {
  const shared = among.some((o) => o.id !== player.id && nameKey(o.displayName) === nameKey(player.displayName));
  const text =
    shared && player.matchCount > 0 && player.lastPlayed
      ? `${matchesText(player.matchCount)} · ${lastPlayedText(player.lastPlayed)}`
      : matchesText(player.matchCount);
  return (
    <small className="flex flex-col items-end gap-1 text-right text-sm font-medium text-(--em-sub)">
      <span>{text}</span>
      {player.waitingMerge && <span className={warnTag}>Possible duplicate, waiting for an Admin</span>}
    </small>
  );
}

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
            <PlayerHint player={p} among={lookAlikes} />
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
