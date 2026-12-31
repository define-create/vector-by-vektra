"use client";

import type { ReactNode } from "react";
import { isFixed, nextSlot, slotLabel, teamNames, type Draft, type DraftPlayer, type Team } from "@/lib/enter/draft";
import OneTapScore from "./OneTapScore";
import ScorePad from "./ScorePad";
import { NameTile, RosterLink, SearchTile, filled } from "./ui";

interface PoolPlayer {
  id: string;
  displayName: string;
}

/**
 * The Tray layout (spec #15): the Match card on top, one row per Team with its
 * names and a score box, and a panel at the bottom with the name grid until
 * four Players are in, then the score in one tap (#148), or after "Past 11"
 * the score pad for `scoreTeam`.
 */
export default function TrayView({
  draft,
  pool,
  scoreTeam,
  oneTap,
  onOneTapScore,
  onOpenPad,
  onPick,
  onSearch,
  nameField,
  onRoster,
  nextMatch,
  onClearSlot,
  onScoreBox,
  onScore,
}: {
  draft: Draft;
  /** The name grid, in order, without anyone already in the Match. */
  pool: PoolPlayer[];
  scoreTeam: Team | null;
  /** The score in one tap is up: the score boxes show – until it's in. */
  oneTap: boolean;
  onOneTapScore: (scores: [number, number]) => void;
  /** "Past 11, or another score": today's score pad. */
  onOpenPad: () => void;
  onPick: (player: DraftPlayer) => void;
  onSearch: () => void;
  /** Shown in place of the name grid when the Club has nobody to pick (#100). */
  nameField?: ReactNode;
  /** Opens the Event's Roster; null when there's none to open. */
  onRoster: (() => void) | null;
  /**
   * After a save (#150): Next Match?, in the panel in place of the names. The empty Match card waits
   * for the next Match meanwhile, so the Saved note, the picks and the button fit the phone.
   */
  nextMatch?: ReactNode;
  onClearSlot: (slot: number) => void;
  /** A score box was tapped: its score is cleared and the pad moves to it. */
  onScoreBox: (team: Team) => void;
  onScore: (score: number) => void;
}) {
  const next = nextSlot(draft);
  const namesIn = next === -1;

  const name = (slot: number) => {
    const p = draft.slots[slot];
    if (!p) {
      return slot === next ? (
        <span className="text-(--em-act-text) underline decoration-dashed decoration-3 underline-offset-4">
          {slotLabel(draft, slot)}
        </span>
      ) : (
        <span className="font-medium text-(--em-sub)">{slotLabel(draft, slot)}</span>
      );
    }
    if (isFixed(draft, slot)) return <span>{p.name} (you)</span>;
    return (
      <button type="button" className="text-left" aria-label={`Clear ${p.name}`} onClick={() => onClearSlot(slot)}>
        {p.name}
      </button>
    );
  };

  const scoreBox = (team: Team) => {
    const box = "grid h-[60px] w-[72px] flex-none place-content-center rounded-[14px] border-2 border-(--em-edge) text-3xl font-extrabold";
    if (!namesIn || oneTap) {
      return (
        <span className={`${box} text-(--em-sub)`} aria-hidden="true">
          –
        </span>
      );
    }
    const score = draft.scores[team];
    const active = scoreTeam === team;
    return (
      <button
        type="button"
        aria-label={
          score === null ? `Score for ${teamNames(draft, team)}` : `Change the score of ${teamNames(draft, team)}`
        }
        aria-pressed={active}
        className={[box, active ? "outline-4 -outline-offset-1 outline-(--em-act)" : ""].join(" ")}
        onClick={() => onScoreBox(team)}
      >
        {score ?? ""}
      </button>
    );
  };

  const teamRow = (team: Team) => (
    <div
      data-testid={`tray-team-${team + 1}`}
      className={[
        "flex items-center gap-2.5 py-2.5 pr-3 pl-4",
        team === 1 ? "border-t-2 border-(--em-edge)" : "",
      ].join(" ")}
    >
      <div className="grid min-w-0 flex-1 gap-[3px] text-[19px] font-bold [&>*]:max-w-full [&>*]:justify-self-start [&>*]:truncate">
        {name(team * 2)}
        {name(team * 2 + 1)}
      </div>
      {scoreBox(team)}
    </div>
  );

  return (
    <>
      {!nextMatch && (
        <div data-testid="tray-card" className={`flex-none overflow-hidden rounded-2xl border-2 ${filled}`}>
          {teamRow(0)}
          {teamRow(1)}
        </div>
      )}
      <div className="flex-1" />
      <div className="-mx-3.5 -mb-3 grid gap-[9px] rounded-t-[22px] bg-(--em-soft) p-3.5">
        {nextMatch ? (
          nextMatch
        ) : !namesIn ? (
          <>
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="text-[17px] font-bold">{slotLabel(draft, next)}</h2>
              {onRoster && <RosterLink onClick={onRoster} />}
            </div>
            {nameField ?? (
              <div className="grid grid-cols-2 gap-2">
                {pool.map((p) => (
                  <NameTile
                    key={p.id}
                    name={p.displayName}
                    onClick={() => onPick({ kind: "player", id: p.id, name: p.displayName })}
                  />
                ))}
                <SearchTile onClick={onSearch} />
              </div>
            )}
          </>
        ) : oneTap ? (
          <>
            <h2 className="text-[17px] font-bold">Who won? Tap the score</h2>
            <OneTapScore draft={draft} onScore={onOneTapScore} onOther={onOpenPad} />
          </>
        ) : (
          scoreTeam !== null && (
            <>
              <h2 className="text-[17px] font-bold">Score for {teamNames(draft, scoreTeam)}</h2>
              <ScorePad team={teamNames(draft, scoreTeam)} onScore={onScore} />
            </>
          )
        )}
      </div>
    </>
  );
}
