"use client";

import { useState } from "react";
import { addRow, ghostButton, sheetRow, warnBox, warnTag } from "./ui";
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

/** The Players found for a new name who could be the person meant (anyone opted out can't be chosen). */
const lookAlikesOf = (found: FoundPlayer[]) => found.filter((p) => !p.optOutPredictions);

/** The one button, everywhere, that adds a typed name as a new Player (#99). */
export function AddNewPlayerButton({ name, onAdd }: { name: string; onAdd: (name: string) => void }) {
  return (
    <button type="button" className={addRow} onClick={() => onAdd(name)}>
      Add &ldquo;{name}&rdquo; as a new Player
    </button>
  );
}

/**
 * The rule for adding the name `q` as a new Player (#99): `offer` adds it at
 * once, or first warns when Players with a similar name were `found`. The
 * warning belongs to the name it was raised for, so it goes when the search
 * box changes, and when nobody alike is left to show.
 */
export function useNewPlayer(q: string, found: FoundPlayer[], add: (name: string) => void) {
  const [warnedFor, setWarnedFor] = useState<string | null>(null);
  const lookAlikes = lookAlikesOf(found);
  const warning = warnedFor !== null && nameKey(warnedFor) === nameKey(q) && lookAlikes.length > 0;
  return {
    lookAlikes,
    /** The name being warned about, or null. */
    warning: warning ? warnedFor : null,
    offer: (name: string) => (lookAlikes.length > 0 ? setWarnedFor(name) : add(name)),
  };
}

/**
 * Shown before a new name becomes a Player only when Players with a similar
 * name exist: they're offered first (#38). With none, the name is added at
 * once (#99).
 */
export default function LookAlikeWarning({
  name,
  lookAlikes,
  onPick,
  onAdd,
}: {
  name: string;
  lookAlikes: FoundPlayer[];
  onPick: (player: FoundPlayer) => void;
  onAdd: () => void;
}) {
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
