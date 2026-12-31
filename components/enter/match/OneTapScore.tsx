"use client";

import { teamNames, type Draft, type Team } from "@/lib/enter/draft";
import { filled, focus } from "./ui";

/** A game to 11 won by 2 or more: the losers' points, 0 to 9. */
const LOSER_POINTS = Array.from({ length: 10 }, (_, x) => x);

const tileShape = "h-11 min-w-0 rounded-xl border-2 text-[17px] font-bold whitespace-nowrap active:scale-[.97] transition-transform";

/**
 * The score in one tap (#148): a group a Team, the final scores it could have
 * won by, 11–0 to 11–9. One tap gives both Teams' points and the winner, so a
 * Match can't end in a tie. Any other score goes through today's score pad.
 */
export default function OneTapScore({
  draft,
  onScore,
  onOther,
}: {
  draft: Draft;
  /** Both Teams' points, Team 1's first. */
  onScore: (scores: [number, number]) => void;
  onOther: () => void;
}) {
  const group = (team: Team) => {
    const spoken = [draft.slots[team * 2], draft.slots[team * 2 + 1]].map((p) => p?.name ?? "?").join(" and ");
    return (
      <div key={team} className="grid gap-1.5">
        <p className="text-[14px] font-bold text-(--em-sub)">{teamNames(draft, team)} won</p>
        <div className="grid grid-cols-5 gap-1.5">
          {LOSER_POINTS.map((x) => (
            <button
              key={x}
              type="button"
              aria-label={`${spoken} won 11 to ${x}`}
              className={`${tileShape} ${filled} ${focus}`}
              onClick={() => onScore(team === 0 ? [11, x] : [x, 11])}
            >
              11–{x}
            </button>
          ))}
        </div>
      </div>
    );
  };

  return (
    <div className="grid gap-2.5">
      {group(0)}
      {group(1)}
      <button
        type="button"
        className={`h-11 rounded-xl border-2 border-dashed border-(--em-edge) text-[16px] font-bold text-(--em-act-text) ${focus}`}
        onClick={onOther}
      >
        Past 11, or another score
      </button>
    </div>
  );
}
