"use client";

import { roundQuestion, type Round, type Spot } from "@/lib/enter/round";
import type { DraftPlayer } from "@/lib/enter/draft";
import { MinusIcon, PlusIcon } from "@/components/VectorIcons";
import { CourtAcross } from "./CourtsView";
import type { RecentPlayer } from "./use-enter-lists";
import { filled, focus, textLink } from "./ui";

const countButton = `grid h-[34px] w-[34px] flex-none place-items-center rounded-full border-2 ${filled} disabled:opacity-40 ${focus}`;

/**
 * Courts for a Club's Scorekeeper or Admin (#154): every court of a Round. "Round 1" with − and +
 * around the number of courts while names go in, then each court lying across the phone, 80px tall.
 * Once every court is full, the heading asks for the scores and − and + go, so it fits on one line.
 * The first empty spot glows, and under the courts a tile for each Player not on one puts them
 * there. A filled court's Score pill opens its sheet.
 */
export default function CourtsRound({
  round,
  glowing,
  scoring,
  pool,
  onCourts,
  onSpot,
  onClearSpot,
  onScore,
  onPick,
  onFind,
}: {
  round: Round;
  /** The spot the next Player goes into; null once every court is full. */
  glowing: Spot | null;
  /** The court whose sheet is open (0 for Court 1), or null. */
  scoring: number | null;
  /** Everyone known who isn't on a court. */
  pool: RecentPlayer[];
  /** − or +: the number of courts wanted. */
  onCourts: (count: number) => void;
  onSpot: (spot: Spot) => void;
  onClearSpot: (spot: Spot) => void;
  /** A court's Score pill, or its score, was tapped. */
  onScore: (court: number) => void;
  onPick: (player: DraftPlayer) => void;
  onFind: () => void;
}) {
  const count = round.courts.length;
  return (
    <>
      <div className="flex min-h-8 flex-none items-center justify-between gap-2">
        <h2 className="text-[21px] leading-[1.15] font-extrabold">
          {roundQuestion(round)}
        </h2>
        {glowing && (
          <div className="flex flex-none items-center gap-2">
            <button
              type="button"
              aria-label="One court fewer"
              disabled={count <= 1}
              onClick={() => onCourts(count - 1)}
              className={countButton}
            >
              <MinusIcon size={18} />
            </button>
            <span className="text-[15px] font-bold whitespace-nowrap">
              {count === 1 ? "1 court" : `${count} courts`}
            </span>
            <button
              type="button"
              aria-label="One court more"
              onClick={() => onCourts(count + 1)}
              className={countButton}
            >
              <PlusIcon size={18} />
            </button>
          </div>
        )}
      </div>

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
            onClearSlot={(slot) => onClearSpot({ court: i, slot })}
            onScore={() => onScore(i)}
            onChangeScore={() => onScore(i)}
          />
        ))}
      </div>

      {glowing && (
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
