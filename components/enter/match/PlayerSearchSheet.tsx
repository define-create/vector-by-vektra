"use client";

import PlayerSearch from "./PlayerSearch";
import Sheet from "./Sheet";
import type { DraftPlayer } from "@/lib/enter/draft";

/**
 * "Search or add": a search over the Club, with "Add '…' as a new Player". One
 * tap adds the name (#99); when Players with a similar name exist, the
 * look-alike warning comes first.
 */
export default function PlayerSearchSheet({
  isTaken,
  onPick,
  onClose,
}: {
  /** Whether this Player is already in the Match (hidden from the results). */
  isTaken: (id: string) => boolean;
  onPick: (player: DraftPlayer) => void;
  onClose: () => void;
}) {
  return (
    <Sheet title="Find a Player" closeLabel="Cancel" onClose={onClose}>
      <PlayerSearch autoFocus label="Search or add a Player" isTaken={isTaken} onPick={onPick} />
    </Sheet>
  );
}
