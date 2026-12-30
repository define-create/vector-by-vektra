"use client";

// "Played here before?" (#134): a signed-in Player joining a Club with
// Unclaimed Players picks the one their Matches were recorded under, and the
// Club's Admins are asked to add them. They join either way.

import { useState, type ReactNode } from "react";
import { nameKey } from "@/lib/name-key";
import { clubDateLabel } from "@/lib/time/club-day";
import type { UnclaimedToPick } from "@/lib/services/joining";
import { Button } from "@/components/Button";
import { SearchField } from "@/components/Field";
import { List, ListChoice } from "@/components/List";
import { SignedOutPage } from "@/components/SignedOutPage";

interface Props {
  clubName: string;
  /** The Club's Unclaimed Players, the likely ones first. */
  players: UnclaimedToPick[];
  /** The notice when joining failed, if it did. */
  problem: ReactNode;
  busy: boolean;
  onAsk: (playerId: string) => void;
  onNewHere: () => void;
}

/** "14 Matches · last played Dec 19". */
function facts({ matchCount, lastPlayed }: UnclaimedToPick): string {
  const matches = `${matchCount} ${matchCount === 1 ? "Match" : "Matches"}`;
  return lastPlayed ? `${matches} · last played ${clubDateLabel(new Date(lastPlayed), new Date())}` : matches;
}

export function PlayedHereBefore({ clubName, players, problem, busy, onAsk, onNewHere }: Props) {
  const [find, setFind] = useState("");
  const [chosen, setChosen] = useState<string | null>(null);
  const [pressed, setPressed] = useState<"ask" | "new" | null>(null);

  // Before anything is typed, the likely ones; then any whose Nickname contains it.
  const typed = nameKey(find);
  const shown = typed ? players.filter((p) => nameKey(p.name).includes(typed)) : players.filter((p) => p.likely);
  // A Player the search hides can't be asked about.
  const picked = shown.find((p) => p.id === chosen);

  return (
    <SignedOutPage
      title="Played here before?"
      line={`If your Matches in ${clubName} were recorded under another name, find it here.`}
    >
      {problem}
      <SearchField
        label="Find the Player recorded for you"
        value={find}
        onChange={(e) => setFind(e.target.value)}
        autoComplete="off"
      />
      {shown.length > 0 ? (
        <div role="radiogroup" aria-label="Players recorded in this Club">
          <List>
            {shown.map((p) => (
              <ListChoice key={p.id} chosen={p.id === chosen} onChoose={() => setChosen(p.id)}>
                <p className="truncate text-body font-semibold text-ink">{p.name}</p>
                <p className="text-caption text-meta">{facts(p)}</p>
              </ListChoice>
            ))}
          </List>
        </div>
      ) : (
        typed && <p className="text-small text-meta">No Player recorded in {clubName} has that name.</p>
      )}
      <Button
        kind="main"
        full
        disabled={busy || !picked}
        onClick={() => {
          if (!picked) return;
          setPressed("ask");
          onAsk(picked.id);
        }}
      >
        {busy && pressed === "ask" ? "Joining…" : "Ask to add their Matches"}
      </Button>
      <Button
        kind="secondary"
        full
        disabled={busy}
        onClick={() => {
          setPressed("new");
          onNewHere();
        }}
      >
        {busy && pressed === "new" ? "Joining…" : "No, I'm new here"}
      </Button>
      <p className="-mt-1 text-center text-caption text-meta">A Club Admin checks first. You join either way.</p>
    </SignedOutPage>
  );
}
