"use client";

import { useState } from "react";
import { teamNames, type Draft, type Team } from "@/lib/enter/draft";
import OneTapScore from "./OneTapScore";
import ScorePad, { NumberPad } from "./ScorePad";
import Sheet from "./Sheet";
import { Question } from "./EnterLines";

/**
 * A Round's court being scored (#154): "Court 3 · who won?", with the score in one tap for that
 * court's Teams. "Past 11, or another score" asks each Team's points on today's score pad in the
 * sheet, and "Other" its number pad, in the sheet's place as one sheet can't open over another.
 */
export default function CourtScoreSheet({
  court,
  number,
  onScore,
  onClose,
}: {
  court: Draft;
  number: number;
  /** Both Teams' points, Team 1's first. */
  onScore: (scores: [number, number]) => void;
  onClose: () => void;
}) {
  /** The pad: Team 1's points once given, or null while the score in one tap is up. */
  const [pad, setPad] = useState<{ first: number | null } | null>(null);
  const [other, setOther] = useState(false);
  const title = `Court ${number} · who won?`;
  const team: Team = pad?.first == null ? 0 : 1;

  function points(v: number) {
    setOther(false);
    if (pad?.first == null) setPad({ first: v });
    else onScore([pad.first, v]);
  }

  if (other) return <NumberPad title={`Score for ${teamNames(court, team)}`} onCancel={() => setOther(false)} onOk={points} />;
  return (
    <Sheet title={title} onClose={onClose}>
      {pad ? (
        <>
          <Question text={`What did ${teamNames(court, team)} score?`} hint={null} onCourt />
          <ScorePad team={teamNames(court, team)} onScore={points} onOther={() => setOther(true)} />
        </>
      ) : (
        <OneTapScore draft={court} onScore={onScore} onOther={() => setPad({ first: null })} />
      )}
    </Sheet>
  );
}
