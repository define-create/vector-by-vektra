"use client";

import { movesOnTap, roundQuestion, sittingOutLine, type FillWay, type Round, type Spot } from "@/lib/enter/round";
import { playerKey } from "@/lib/enter/round-fill";
import type { DraftPlayer } from "@/lib/enter/draft";
import { SegmentedChoice } from "@/components/Segmented";
import { MinusIcon, PlusIcon } from "@/components/VectorIcons";
import { CourtAcross } from "./CourtsView";
import { Question } from "./EnterLines";
import type { RecentPlayer } from "./use-enter-lists";
import { filled, focus, headingLink, textLink } from "./ui";

const countButton = `grid h-[34px] w-[34px] flex-none place-items-center rounded-full border-2 ${filled} disabled:opacity-40 ${focus}`;
const pill = `h-9 flex-none rounded-full border-2 px-3.5 text-[15px] font-bold whitespace-nowrap ${filled}`;

const WAYS = [
  { value: "winners", label: "Winners up" },
  { value: "shuffle", label: "Shuffle" },
  { value: "same", label: "Same" },
] as const satisfies readonly { value: FillWay; label: string }[];

/** A Player moved from another court (#155): for the line under Sitting out. */
export interface Moved {
  name: string;
  /** The court they moved to, numbered from 1. */
  to: number;
}

/**
 * Courts for a Club's Scorekeeper or Admin (#154): every court of a Round, each lying across the
 * phone, 80px tall. A filled court's Score pill opens its sheet.
 *
 * Round 1: "Round 1" with − and + around the number of courts while names go in. The first empty
 * spot glows, and under the courts a tile for each Player not on one puts them there. Once every
 * court is full, the heading asks for the scores, − and + go, so it fits on one line, and the
 * Roster's other Players are Sitting out.
 *
 * From Round 2 (#155), the courts come filled: "Who's playing" opens the Roster, and Winners up /
 * Shuffle / Same fills them again. Whoever sits out is under the courts. A tapped name sits out and
 * its spot glows; then a Player sitting out, or one tapped on another court, goes there.
 */
export default function CourtsRound({
  round,
  glowing,
  chosen,
  scoring,
  pool,
  sittingOut,
  moved,
  onCourts,
  onWay,
  onRoster,
  onSpot,
  onNameTap,
  onScore,
  onPick,
  onFind,
}: {
  round: Round;
  /** The spot the next Player goes into; null once every court is full. */
  glowing: Spot | null;
  /** The empty spot tapped or cleared last: from Round 2 names on other courts move there. */
  chosen: Spot | null;
  /** The court whose sheet is open (0 for Court 1), or null. */
  scoring: number | null;
  /** Everyone known who isn't on a court, for Round 1's tiles. */
  pool: RecentPlayer[];
  /** Who sits out: from Round 2 the fill's; in Round 1 the Roster's Players not on a court. */
  sittingOut: DraftPlayer[];
  /** The Player moved last, until the next change. */
  moved: Moved | null;
  /** − or +: the number of courts wanted. */
  onCourts: (count: number) => void;
  onWay: (way: FillWay) => void;
  /** Opens the Roster; null with No Event. */
  onRoster: (() => void) | null;
  onSpot: (spot: Spot) => void;
  /** A name on a court was tapped: it clears, or from Round 2 may move to the glowing spot. */
  onNameTap: (spot: Spot) => void;
  /** A court's Score pill, or its score, was tapped. */
  onScore: (court: number) => void;
  onPick: (player: DraftPlayer) => void;
  onFind: () => void;
}) {
  const count = round.courts.length;
  const isFilled = round.fill !== null;
  const findOrAdd = (
    <button type="button" onClick={onFind} className={headingLink}>
      Find or add
    </button>
  );
  const courtCount = glowing && (
    <div className="flex flex-none items-center gap-2 self-center">
      <button
        type="button"
        aria-label="One court fewer"
        disabled={count <= 1}
        onClick={() => onCourts(count - 1)}
        className={countButton}
      >
        <MinusIcon size={18} />
      </button>
      <span className="text-[15px] font-bold whitespace-nowrap">{count === 1 ? "1 court" : `${count} courts`}</span>
      <button type="button" aria-label="One court more" onClick={() => onCourts(count + 1)} className={countButton}>
        <PlusIcon size={18} />
      </button>
    </div>
  );
  const whoIsPlaying = onRoster && (
    <button type="button" onClick={onRoster} className={headingLink}>
      Who&apos;s playing
    </button>
  );

  const line = !isFilled
    ? null
    : glowing
      ? moved
        ? `${moved.name} moved to Court ${moved.to}. Tap a name for Court ${glowing.court + 1}'s glowing spot.`
        : "Tap a name for the glowing spot. Someone from another court moves here, and their old spot glows next."
      : [sittingOutLine(round), "Tap a name to change it."].filter(Boolean).join(" ");
  // Round 1 shows its tiles while a spot glows, and Sitting out once every court is full.
  const showSittingOut = sittingOut.length > 0 && (isFilled || !glowing);
  const picking = isFilled && glowing !== null;

  return (
    <>
      <Question
        text={roundQuestion(round, glowing)}
        hint={null}
        onCourt
        action={isFilled ? (glowing ? findOrAdd : whoIsPlaying) : courtCount}
      />

      {round.fill && <SegmentedChoice label="Fill the courts" options={WAYS} value={round.fill.way} onChange={onWay} wide />}

      <div className="grid flex-none gap-2.5">
        {round.courts.map((court, i) => (
          <CourtAcross
            key={i}
            draft={court}
            number={i + 1}
            testId={`round-court-${i + 1}`}
            filling={glowing?.court === i ? glowing.slot : -1}
            glowing={scoring === i}
            onSpot={(slot) => onSpot({ court: i, slot })}
            onClearSlot={(slot) => onNameTap({ court: i, slot })}
            moveTo={movesOnTap(round, chosen, { court: i, slot: 0 }) ? chosen.court + 1 : undefined}
            ofRound
            onScoreTap={() => onScore(i)}
          />
        ))}
      </div>

      {showSittingOut && (
        <div data-testid="sitting-out" className="flex flex-none flex-wrap items-center gap-2">
          <span className="text-[14px] font-bold text-(--em-sub)">Sitting out</span>
          {sittingOut.map((p) =>
            picking ? (
              <button
                key={playerKey(p)}
                type="button"
                data-testid="sitting-out-player"
                onClick={() => onPick(p)}
                className={`${pill} border-dashed !border-(--em-act-text) transition-transform active:scale-[.97] ${focus}`}
              >
                {p.name}
              </button>
            ) : (
              <span key={playerKey(p)} data-testid="sitting-out-player" className={`${pill} inline-flex items-center`}>
                {p.name}
              </span>
            ),
          )}
        </div>
      )}
      {line && <p className="flex-none text-[14px] leading-[1.4] text-(--em-sub)">{line}</p>}

      {glowing && !isFilled && (
        <div data-testid="round-tiles" className="grid flex-none gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[14px] font-bold text-(--em-sub)">
              Tap a Player into the glowing spot
            </p>
            <button
              type="button"
              onClick={onFind}
              className={`${textLink} flex-none text-[15px]`}
            >
              Find or add
            </button>
          </div>
          <div data-testid="round-tile-grid" className="grid grid-cols-3 gap-2">
            {pool.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() =>
                  onPick({ kind: "player", id: p.id, name: p.displayName })
                }
                className={`h-11 min-w-0 truncate rounded-xl border-2 ${filled} px-1.5 text-[15px] font-semibold active:scale-[.97] transition-transform ${focus}`}
              >
                {p.displayName}
              </button>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
