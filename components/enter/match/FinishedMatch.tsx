"use client";

import { isFixed, teamNames, winner, type Draft, type Team } from "@/lib/enter/draft";
import { filled } from "./ui";

/**
 * The finished Match: a filled block per Team with its names and score (#145).
 * The score is green for the winners and rose for the losers, and screen
 * readers hear "Won" or "Lost". Tapping a name clears it, which goes back to
 * that question; tapping a score clears both, for the score in one tap again
 * (#148). A tie leaves both neutral.
 */
export default function FinishedMatch({
  draft,
  onClearSlot,
  onChangeScore,
}: {
  draft: Draft;
  onClearSlot: (slot: number) => void;
  onChangeScore: () => void;
}) {
  const w = winner(draft);
  const tie = w === "tie";

  const block = (team: Team) => {
    const result = w === null || tie ? null : w === team ? "won" : "lost";
    return (
      <div
        data-testid={`team-${team + 1}`}
        data-result={result ?? "none"}
        className={`flex flex-none gap-3 rounded-2xl border-2 ${filled} p-3`}
      >
        <div className="grid min-w-0 flex-1 content-center gap-1.5 text-[22px] font-bold">
          {[team * 2, team * 2 + 1].map((slot) => {
            const p = draft.slots[slot];
            if (!p) return null;
            const label = p.kind === "me" ? `${p.name} (you)` : p.name;
            return isFixed(draft, slot) ? (
              <span key={slot} className="truncate">
                {label}
              </span>
            ) : (
              <button key={slot} type="button" className="max-w-full justify-self-start truncate text-left" onClick={() => onClearSlot(slot)}>
                {label}
              </button>
            );
          })}
          {result && <span className="sr-only">{result === "won" ? "Won" : "Lost"}</span>}
        </div>
        <button
          type="button"
          aria-label={`Change the score of ${teamNames(draft, team)}`}
          className={[
            "w-[84px] flex-none rounded-xl text-[40px] leading-none font-extrabold",
            result === "won"
              ? "bg-(--em-won) text-(--em-won-ink)"
              : result === "lost"
                ? "bg-(--em-lost) text-(--em-lost-ink)"
                : "border-2 border-(--em-edge)",
          ].join(" ")}
          onClick={onChangeScore}
        >
          {draft.scores[team]}
        </button>
      </div>
    );
  };

  return (
    <>
      {block(0)}
      <div className="-my-1.5 text-center font-bold text-(--em-sub)">vs</div>
      {block(1)}
      <p className="text-center text-[15px] text-(--em-sub)">
        {tie ? "Scores can't be level. Tap a score to change it." : "Tap a name or the score to change it"}
      </p>
    </>
  );
}
