"use client";

import type { ReactNode } from "react";
import { isFixed, nextSlot, resultLine, spotLabel, teamNames, winner, type Draft, type Team } from "@/lib/enter/draft";
import { PlusIcon } from "@/components/VectorIcons";
import { focus } from "./ui";

/**
 * What the court layouts share (#151, #152, #153): Court draws the court from above, Baseline from
 * your baseline and Courts across the phone, but their spots, their score and the result line under
 * the court work the same.
 */

/** Where a Match stands on a court. */
export function courtState(draft: Draft) {
  /** All four names are in: the court is shorter, so the score fits under it. */
  const fourIn = nextSlot(draft) === -1;
  /** The score is on the court only while all four are in: a cleared name takes it off until the fourth is back. */
  const scored = fourIn && draft.scores[0] !== null && draft.scores[1] !== null;
  const w = scored ? winner(draft) : null;
  /** Whether a Team won: null until there's a winner on the court. */
  const won = (team: Team) => (w === null || w === "tie" ? null : w === team);
  return { fourIn, scored, won };
}

/** What a court drawing gets from the page: Court, Baseline and Courts take the same props, so any can be drawn. */
export interface CourtDrawingProps {
  draft: Draft;
  /** The spot being filled: -1 when none is, with all four in or, on Courts, after a save. */
  filling: number;
  /** An empty spot was tapped: it's the one filled next. */
  onSpot: (slot: number) => void;
  onClearSlot: (slot: number) => void;
  /** The score box was tapped: the score in one tap again. */
  onChangeScore: () => void;
  /** What's asked next, under the court. */
  children?: ReactNode;
}

/** A spot's size: Court's, Baseline's near or far (beyond the net) spots, or Courts' small court. */
type SpotSize = "court" | "near" | "far" | "courts";
/** Each size's name, its empty pill and the pill's plus. */
const SIZES: Record<SpotSize, { name: string; pill: string; plus: number }> = {
  court: { name: "text-[19px]", pill: "h-10 px-3.5 text-[15px]", plus: 16 },
  near: { name: "text-[20px]", pill: "h-10 px-3.5 text-[15px]", plus: 16 },
  far: { name: "text-[16px]", pill: "h-9 px-2.5 text-[14px]", plus: 15 },
  courts: { name: "text-[16px]", pill: "h-[30px] px-2.5 text-[13px]", plus: 13 },
};

/** The Team a court spot belongs to: slots 0 and 1 are yours, 2 and 3 theirs. */
export const teamOf = (slot: number): Team => (slot < 2 ? 0 : 1);

/**
 * A spot on a court: a Player's name, which clears it when tapped, or an empty dashed pill, which
 * makes it the spot being filled. The spot being filled glows. Each is a tap target at least 44px
 * each way, the pill inside it. Baseline's far spots are smaller, 16px names and 36px pills, and
 * Courts' smaller still, 16px names and 30px pills. On a filled Round, while a spot on another court
 * glows, a name moves there instead (#155). The Recorder's name is never cleared.
 */
export function CourtSpot({
  draft,
  slot,
  filling,
  faded,
  size,
  onSpot,
  onClearSlot,
  moveTo,
}: {
  draft: Draft;
  slot: number;
  filling: number;
  /** The spot's Team lost: its name fades to half. */
  faded: boolean;
  size: SpotSize;
  onSpot: (slot: number) => void;
  onClearSlot: (slot: number) => void;
  /** The number of the court a tapped name moves to, when it moves rather than clears. */
  moveTo?: number;
}) {
  const sized = SIZES[size];
  const p = draft.slots[slot];
  if (!p) {
    const label = spotLabel(draft, slot);
    const on = slot === filling;
    return (
      <button
        type="button"
        aria-label={`${label}, ${on ? "being filled" : "empty"}`}
        onClick={() => onSpot(slot)}
        className={`inline-flex min-h-11 max-w-full min-w-11 items-center justify-center rounded-full ${focus}`}
      >
        <span
          className={[
            "inline-flex max-w-full items-center gap-1 rounded-full border-2 bg-(--em-court) font-bold",
            sized.pill,
            on
              ? "border-solid border-(--em-act-text) text-(--em-act-text) shadow-[0_0_0_5px_var(--em-glow)]"
              : "border-dashed border-(--em-court-line) opacity-90",
          ].join(" ")}
        >
          <PlusIcon size={sized.plus} />
          <span className="truncate">{label}</span>
        </span>
      </button>
    );
  }
  const fade = faded ? "opacity-50" : "";
  const name = (
    <>
      <span className={`block truncate ${sized.name} font-extrabold`}>{p.name}</span>
      {p.kind === "me" && <span className="block text-[13px] font-semibold text-(--em-sub)">you</span>}
    </>
  );
  return isFixed(draft, slot) || p.kind === "me" ? (
    <span className={`block max-w-full text-center ${fade}`}>{name}</span>
  ) : (
    <button
      type="button"
      aria-label={moveTo ? `Move ${p.name} to Court ${moveTo}` : `Clear ${p.name}`}
      onClick={() => onClearSlot(slot)}
      className={`flex min-h-11 max-w-full min-w-11 flex-col justify-center text-center ${fade} ${focus}`}
    >
      {name}
    </button>
  );
}

/** The score box's name for screen readers: both Teams' points. */
export const scoreLabel = (draft: Draft) =>
  `Change the score: ${teamNames(draft, 0, " and ")} ${draft.scores[0]}, ${teamNames(draft, 1, " and ")} ${draft.scores[1]}`;

/** Under the court once the score is in: the result line with the score in emerald, and how to change it. */
export function ResultBelow({ draft }: { draft: Draft }): ReactNode {
  const w = winner(draft);
  const line = resultLine(draft);
  /** The winners' points first, in emerald at the end of the result line. */
  const score = w === 0 || w === 1 ? `${draft.scores[w]}–${draft.scores[w === 0 ? 1 : 0]}` : "";
  return (
    <>
      {line && (
        <p className="mt-1 text-center text-[22px] leading-[1.3] font-extrabold">
          {line.slice(0, line.length - score.length)}
          <span className="text-(--em-act-text)">{score}</span>
        </p>
      )}
      <p className="text-center text-[15px] text-(--em-sub)">
        {line ? "Tap a name or the score to change it" : "Scores can't be level. Tap the score to change it."}
      </p>
    </>
  );
}
