"use client";

import { isFixed, teamNames, winner, type Draft, type Team } from "@/lib/enter/draft";

/**
 * The finished Match: one large block per Team with its names and score. The
 * winner is solid green with WON, the loser outlined red with LOST. Tapping a
 * name or a score clears it, which goes back to that question. A tie leaves
 * both neutral.
 */
export default function FinishedMatch({
  draft,
  onClearSlot,
  onClearScore,
}: {
  draft: Draft;
  onClearSlot: (slot: number) => void;
  onClearScore: (team: Team) => void;
}) {
  const w = winner(draft);
  const tie = w === "tie";

  const block = (team: Team) => {
    const result = w === null || tie ? null : w === team ? "won" : "lost";
    return (
      <div
        data-testid={`team-${team + 1}`}
        data-result={result ?? "none"}
        className={[
          "flex min-h-[150px] gap-2.5 rounded-[22px] border-3 px-4 py-3.5",
          result === "won"
            ? "border-(--em-won) bg-(--em-won) text-(--em-won-ink)"
            : result === "lost"
              ? "border-(--em-lost)"
              : "border-(--em-line)",
        ].join(" ")}
      >
        <div className="grid min-w-0 flex-1 content-center gap-2 text-[22px] font-bold">
          {[team * 2, team * 2 + 1].map((slot) => {
            const p = draft.slots[slot];
            if (!p) return null;
            const label = p.kind === "me" ? `${p.name} (you)` : p.name;
            return isFixed(draft, slot) ? (
              <span key={slot} className="truncate">
                {label}
              </span>
            ) : (
              <button key={slot} type="button" className="justify-self-start truncate text-left" onClick={() => onClearSlot(slot)}>
                {label}
              </button>
            );
          })}
          {result && (
            <span>
              <b
                className={[
                  "inline-block rounded-lg px-2.5 py-0.5 text-base font-extrabold tracking-wide",
                  result === "won" ? "bg-(--em-won-ink) text-(--em-won)" : "bg-(--em-lost) text-(--em-lost-ink)",
                ].join(" ")}
              >
                {result === "won" ? "WON" : "LOST"}
              </b>
            </span>
          )}
        </div>
        <button
          type="button"
          aria-label={`Change the score of ${teamNames(draft, team)}`}
          className="grid w-24 flex-none place-content-center text-center text-[64px] leading-none font-extrabold"
          onClick={() => onClearScore(team)}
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
        {tie ? "Scores can't be level. Tap a score to change it." : "Tap a name or score to change it"}
      </p>
    </>
  );
}
