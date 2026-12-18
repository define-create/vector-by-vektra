"use client";

import { useState } from "react";
import MatchCard from "./MatchCard";
import PlayerPicker, { type Choices } from "./PlayerPicker";
import ScoreSheet from "./ScoreSheet";
import { teamNames, type DraftPlayer, type Team } from "@/lib/enter/draft";
import {
  asDraft,
  choosePlayer,
  personKey,
  problemsOf,
  setCardScore,
  swapPlayers,
  takenIn,
  type Review,
} from "@/lib/enter/review";

/**
 * One Match to put right, on the same card, name picker and score pad as the
 * review of a typed round: for raising a Dispute (#47) and for adjusting one
 * (#48). `review` holds that Match only.
 */
export default function ResultEditor({
  review,
  choices,
  onChange,
}: {
  review: Review;
  choices: Choices;
  onChange: (next: (review: Review) => Review) => void;
}) {
  const [picking, setPicking] = useState<{ slot: number; startAtNew?: boolean } | null>(null);
  const [scoring, setScoring] = useState<Team | null>(null);

  const card = review.cards[0]!;
  const { id } = card;
  const isTaken = takenIn(review, id);

  const scored = (score: number) => {
    const other: Team = scoring === 0 ? 1 : 0;
    onChange((r) => setCardScore(r, id, scoring!, score));
    setScoring(card.scores[other] === null ? other : null);
  };

  return (
    <>
      <MatchCard
        card={card}
        problems={problemsOf(review, card)}
        kept={false}
        pool={[]}
        isTaken={isTaken}
        onName={(slot, startAtNew) => setPicking({ slot, startAtNew })}
        onPick={(slot, player) => onChange((r) => choosePlayer(r, id, slot, player))}
        onFill={() => {}}
        onScoreBox={setScoring}
        onScore={(team, score) => onChange((r) => setCardScore(r, id, team, score))}
      />
      {picking && (
        <PlayerPicker
          name={card.names[picking.slot]!}
          choices={choices}
          isTaken={isTaken}
          startAtNew={picking.startAtNew}
          swap={(picking.slot < 2 ? [2, 3] : [0, 1]).flatMap((slot) => {
            const player = card.names[slot]!.player;
            return player ? [{ slot, player }] : [];
          })}
          onSwap={(slot) => {
            onChange((r) => swapPlayers(r, id, picking.slot, slot));
            setPicking(null);
          }}
          onPick={(player) => {
            onChange((r) => choosePlayer(r, id, picking.slot, player));
            setPicking(null);
          }}
          onClose={() => setPicking(null)}
        />
      )}
      {scoring !== null && (
        <ScoreSheet
          key={scoring}
          team={teamNames(asDraft(card), scoring)}
          onScore={scored}
          onClose={() => setScoring(null)}
        />
      )}
    </>
  );
}

/** Who is offered: the Roster, then everyone else given, each once. */
export function choicesFrom(roster: DraftPlayer[], others: DraftPlayer[]): Choices {
  const seen = new Set(roster.map(personKey));
  const recent = others.filter((p) => !seen.has(personKey(p)) && seen.add(personKey(p)));
  return { roster, recent };
}
