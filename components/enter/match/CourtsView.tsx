"use client";

import type { Draft, Team } from "@/lib/enter/draft";
import { CourtSpot, ResultBelow, courtState, scoreLabel, teamOf, type CourtDrawingProps } from "./court-parts";
import { focus } from "./ui";

/**
 * The Courts layout for a Player (#153): their one court, "Court 1", lying across the phone. Your
 * Team is on the left, theirs on the right, the net down the middle, and the court is 150px tall at
 * every step. Once the four are in, a glowing Score pill sits in the middle of the court; once the
 * score is in, the pill shows it, the winners' points in emerald, and each end of the court has its
 * Team's W or L. The spots, the steps and the result line are Court's (#151). A Scorekeeper or
 * Admin gets every court of a Round instead (CourtsRound, #154).
 */
export default function CourtsView({ draft, filling, onSpot, onClearSlot, onChangeScore, children }: CourtDrawingProps) {
  const { fourIn, scored } = courtState(draft);
  return (
    <>
      <CourtAcross
        draft={draft}
        number={1}
        testId="courts"
        filling={filling}
        glowing={fourIn && !scored}
        onSpot={onSpot}
        onClearSlot={onClearSlot}
        ofRound={false}
        onScoreTap={onChangeScore}
      />
      {scored && <ResultBelow draft={draft} />}
      {children}
    </>
  );
}

const centred = "absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2";
const pillShape = "inline-flex h-9 items-center rounded-full border-2 bg-(--em-bg)";
/** The Score pill's words and edge while it glows: a solid emerald edge and a 5px glow. */
const pillGlowing = "border-(--em-act-text) text-(--em-act-text) shadow-[0_0_0_5px_var(--em-glow)]";

/**
 * One court lying across the phone, under "Court N": a Player's one court, 150px tall, or one of a
 * Round's courts, 80px (#154). The court glows while it's being scored. On a Round's court, a dashed
 * Score pill opens the court's sheet once its four are in, and so does its score; on the one court,
 * the pill glows while the score in one tap is under the court, and the score brings it back.
 */
export function CourtAcross({
  draft,
  number,
  testId,
  filling,
  glowing,
  onSpot,
  onClearSlot,
  ofRound,
  onScoreTap,
  moveTo,
}: {
  draft: Draft;
  number: number;
  testId: string;
  /** The slot glowing on this court, or -1. */
  filling: number;
  /** The court is being scored. */
  glowing: boolean;
  onSpot: (slot: number) => void;
  onClearSlot: (slot: number) => void;
  /** One of a Round's courts, rather than a Player's one court. */
  ofRound: boolean;
  /** The Score pill of a Round's court, or any court's score, was tapped. */
  onScoreTap: () => void;
  /** A tapped name moves to this court's glowing spot, numbered from 1, rather than clearing (#155). */
  moveTo?: number;
}) {
  const { fourIn, scored, won } = courtState(draft);
  const label = `Court ${number}`;

  /** A Team's half: its two service boxes, one above the other, room at the court's end for the W or L. */
  const half = (team: Team) => (
    <div className="flex min-w-0 flex-1 flex-col">
      {[team * 2, team * 2 + 1].map((slot) => (
        <div
          key={slot}
          data-testid={`court-spot-${slot}`}
          className={`flex min-h-0 flex-1 items-center justify-center ${team === 0 ? "pr-2 pl-[30px]" : "pr-[30px] pl-2"} ${
            slot % 2 === 1 ? "border-t-2 border-(--em-court-line)" : ""
          }`}
        >
          <CourtSpot
            draft={draft}
            slot={slot}
            filling={filling}
            faded={won(teamOf(slot)) === false}
            size="courts"
            onSpot={onSpot}
            onClearSlot={onClearSlot}
            moveTo={moveTo}
          />
        </div>
      ))}
    </div>
  );

  const kitchen = (team: Team) => (
    <div
      data-testid={`kitchen-${team + 1}`}
      className={`w-[22px] flex-none bg-(--em-kitchen) ${team === 0 ? "border-l-2" : "border-r-2"} border-(--em-court-line)`}
    />
  );

  /** A Team's W or L, at its end of the court, once the score is in. */
  const mark = (team: Team) => {
    const result = won(team);
    return (
      result !== null && (
        <span
          data-testid={`courts-mark-${team + 1}`}
          aria-hidden="true"
          className={`absolute top-1/2 ${team === 0 ? "left-1.5" : "right-1.5"} grid h-[22px] w-[22px] -translate-y-1/2 place-items-center rounded-full text-[13px] font-extrabold ${
            result ? "bg-(--em-won) text-(--em-won-ink)" : "bg-(--em-lost) text-(--em-lost-ink)"
          }`}
        >
          {result ? "W" : "L"}
        </span>
      )
    );
  };

  const points = (team: Team) => <span className={won(team) ? "text-(--em-act-text)" : "text-(--em-sub)"}>{draft.scores[team]}</span>;

  /** Before the score: the one court's glowing pill, or a Round court's dashed pill that opens its sheet. */
  const scorePill =
    fourIn &&
    !scored &&
    (ofRound ? (
      <button
        type="button"
        aria-label={`Score ${label}`}
        onClick={onScoreTap}
        className={`${centred} inline-flex min-h-11 min-w-11 items-center justify-center rounded-full ${focus}`}
      >
        <span
          data-testid="score-pill"
          className={`${pillShape} px-3.5 text-[15px] font-bold ${glowing ? pillGlowing : "border-dashed border-(--em-edge) text-(--em-act-text)"}`}
        >
          Score
        </span>
      </button>
    ) : (
      <span data-testid="score-pill" className={`${centred} ${pillShape} px-3.5 text-[15px] font-bold ${pillGlowing}`}>
        Score
      </span>
    ));

  return (
    <div data-testid={testId} className="grid flex-none gap-1">
      <p className="text-label text-(--em-sub)">{label}</p>
      <div
        data-testid="courts-court"
        className={`relative flex ${ofRound ? "h-20" : "h-[150px]"} overflow-hidden rounded-[14px] border-2 border-(--em-court-line) bg-(--em-court) ${
          glowing ? "shadow-[0_0_0_4px_var(--em-glow)]" : ""
        }`}
      >
        {half(0)}
        {kitchen(0)}
        <div
          data-testid="net"
          aria-hidden="true"
          className="w-1.5 flex-none border-x-2 border-(--em-court-line) bg-[repeating-linear-gradient(0deg,var(--em-court-line)_0_3px,transparent_3px_7px)]"
        />
        {kitchen(1)}
        {half(1)}
        {mark(0)}
        {mark(1)}
        {scorePill}
        {scored && (
          <button
            type="button"
            aria-label={scoreLabel(draft)}
            onClick={onScoreTap}
            className={`${centred} inline-flex min-h-11 min-w-11 items-center justify-center rounded-full ${focus}`}
          >
            <span className={`${pillShape} border-(--em-court-line) px-3 text-[18px] font-extrabold whitespace-nowrap`}>
              {points(0)} – {points(1)}
            </span>
          </button>
        )}
      </div>
    </div>
  );
}
