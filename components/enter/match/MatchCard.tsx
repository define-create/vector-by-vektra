"use client";

import { nextScoreTeam, nextSlot, slotLabel, teamNames, winner, type DraftPlayer, type Team } from "@/lib/enter/draft";
import { asDraft, isBlank, lastPlayedText, personKey, type Problem, type ReviewCard } from "@/lib/enter/review";
import ScorePad from "./ScorePad";
import { amberChip, smallSearchTile, textLink, tile, warnBox } from "./ui";

/**
 * One Match in the review (#41), as two compact blocks: each Team's names,
 * WON or LOST, and its score, the winner solid green and the loser outlined
 * red. Names still to check are amber with "?". Problems are amber lines under
 * it, each with its fix; a probable duplicate (#42) offers Keep and Drop. A
 * blank card shows the name grid, then the score pad.
 */
export default function MatchCard({
  card,
  problems,
  kept,
  pool,
  isTaken,
  onName,
  onPick,
  onFill,
  onScoreBox,
  onScore,
  onKeep,
  onDrop,
}: {
  card: ReviewCard;
  problems: Problem[];
  /** Submitted although it's a probable duplicate. */
  kept: boolean;
  /** The name grid of a blank card, in order. */
  pool: DraftPlayer[];
  isTaken: (player: DraftPlayer) => boolean;
  /** A name was tapped: choose who it is, or confirm it as new. */
  onName: (slot: number, startAtNew?: boolean) => void;
  onPick: (slot: number, player: DraftPlayer) => void;
  /** A name tapped in the grid: it fills the first empty slot. */
  onFill: (player: DraftPlayer) => void;
  onScoreBox: (team: Team) => void;
  onScore: (team: Team, score: number) => void;
  /** Left out when there's a single Match that can't be dropped: a Dispute (#47). */
  onKeep?: () => void;
  onDrop?: () => void;
}) {
  const draft = asDraft(card);
  const blank = isBlank(card, problems);
  const next = nextSlot(draft);
  const scoreTeam = nextScoreTeam(draft);
  const won = winner(draft);

  const name = (slot: number, result: "won" | "lost" | null) => {
    const { written, player } = card.names[slot]!;
    if (player) {
      const label = player.kind === "me" ? `${player.name} (you)` : player.name;
      return (
        <button type="button" className="py-1 text-left break-words" aria-label={`Change ${label}`} onClick={() => onName(slot)}>
          {label}
          {player.kind === "new" && <small className="ml-1 text-[13px] font-bold">new</small>}
        </button>
      );
    }
    if (written) {
      return (
        <button
          type="button"
          aria-label={`Who is ${written}?`}
          className={[
            "rounded-lg border-2 bg-(--em-warn) px-1.5 py-0.5 text-left break-words text-(--em-warn-ink)",
            result === "won" ? "border-(--em-won-ink)" : "border-(--em-warn)",
          ].join(" ")}
          onClick={() => onName(slot)}
        >
          {written}?
        </button>
      );
    }
    return (
      <button
        type="button"
        className={
          blank && slot !== next
            ? "py-1 font-medium text-(--em-sub)"
            : "py-1 text-(--em-act-text) underline decoration-dashed decoration-2 underline-offset-4"
        }
        onClick={() => onName(slot)}
      >
        {slotLabel(draft, slot)}
      </button>
    );
  };

  const row = (team: Team) => {
    const result = won === null || won === "tie" ? null : won === team ? "won" : "lost";
    return (
      <div
        data-testid={`match-${card.id}-team-${team + 1}`}
        data-result={result ?? "none"}
        className={[
          "flex items-center gap-2.5 rounded-[14px] border-2 py-1 pr-1.5 pl-3 text-[17px] font-bold",
          result === "won"
            ? "border-(--em-won) bg-(--em-won) text-(--em-won-ink)"
            : result === "lost"
              ? "border-(--em-lost)"
              : "border-(--em-line)",
        ].join(" ")}
      >
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-1.5">
          {name(team * 2, result)}
          <span>&amp;</span>
          {name(team * 2 + 1, result)}
        </div>
        {result && (
          <b
            className={[
              "flex-none rounded-lg px-[7px] py-0.5 text-[13px] font-extrabold tracking-wide",
              result === "won" ? "bg-(--em-won-ink) text-(--em-won)" : "bg-(--em-lost) text-(--em-lost-ink)",
            ].join(" ")}
          >
            {result === "won" ? "WON" : "LOST"}
          </b>
        )}
        <button
          type="button"
          aria-label={`${draft.scores[team] === null ? "Enter" : "Change"} the score of ${teamNames(draft, team)}`}
          className="grid h-11 w-11 flex-none place-content-center text-[28px] leading-none font-extrabold"
          onClick={() => onScoreBox(team)}
        >
          {draft.scores[team] ?? "–"}
        </button>
      </div>
    );
  };

  return (
    <section
      id={`match-${card.id}`}
      aria-label={`Match ${card.id}`}
      tabIndex={-1}
      className="grid gap-1.5 border-t-2 border-(--em-soft) pt-3 outline-none"
    >
      {row(0)}
      {row(1)}
      {blank ? (
        <div className="grid gap-2 rounded-[14px] bg-(--em-soft) p-3">
          {next !== -1 ? (
            <div className="grid grid-cols-3 gap-2">
              {pool
                .filter((p) => !isTaken(p))
                .map((p) => (
                  <button key={personKey(p)} type="button" className={tile} onClick={() => onFill(p)}>
                    {p.name}
                  </button>
                ))}
              <button type="button" className={smallSearchTile} onClick={() => onName(next)}>
                Search or add
              </button>
            </div>
          ) : (
            scoreTeam !== null && (
              <>
                <h3 className="font-bold">Score for {teamNames(draft, scoreTeam)}</h3>
                <ScorePad team={teamNames(draft, scoreTeam)} onScore={(v) => onScore(scoreTeam, v)} />
              </>
            )
          )}
        </div>
      ) : (
        problems.map((p) => (
          <ProblemLine
            key={`${p.kind}-${"slot" in p ? p.slot : ""}`}
            problem={p}
            isTaken={isTaken}
            onName={onName}
            onPick={onPick}
            onScoreBox={onScoreBox}
            duplicateActions={
              <>
                <button type="button" className={amberChip} aria-label={`Keep Match ${card.id}`} onClick={onKeep}>
                  Keep
                </button>
                <button type="button" className={amberChip} aria-label={`Drop Match ${card.id}`} onClick={onDrop}>
                  Drop
                </button>
              </>
            }
          />
        ))
      )}
      {onDrop && (
        <div className="flex items-center justify-between text-[15px] text-(--em-sub)">
          <span className="py-1.5">
            Match {card.id}
            {kept && " · Kept"}
          </span>
          {/* A duplicate's own line has Drop. */}
          {!problems.some((p) => p.kind === "duplicate") && (
            <button type="button" className={`${textLink} py-1.5`} aria-label={`Drop Match ${card.id}`} onClick={onDrop}>
              Drop
            </button>
          )}
        </div>
      )}
    </section>
  );
}

/** One amber line: what's wrong, and the ways to fix it. */
function ProblemLine({
  problem,
  isTaken,
  onName,
  onPick,
  onScoreBox,
  duplicateActions,
}: {
  problem: Problem;
  isTaken: (player: DraftPlayer) => boolean;
  onName: (slot: number, startAtNew?: boolean) => void;
  onPick: (slot: number, player: DraftPlayer) => void;
  onScoreBox: (team: Team) => void;
  duplicateActions: React.ReactNode;
}) {
  const chip = (label: string, onClick: () => void) => (
    <button key={label} type="button" className={amberChip} onClick={onClick}>
      {label}
    </button>
  );

  let text = problem.text;
  let fixes: React.ReactNode = null;
  if (problem.kind === "name") {
    const { slot, outside } = problem;
    const guesses = problem.guesses.filter((p) => !isTaken(p));
    if (guesses.length > 0) text += ". Did you mean:";
    const label = (p: DraftPlayer) => {
      if (p.kind === "me") return `${p.name} (you)`;
      return p.kind === "player" && outside && p.id in outside ? `${p.name} · ${lastPlayedText(outside[p.id] ?? null)}` : p.name;
    };
    fixes = (
      <>
        {guesses.map((p) => (
          <button key={personKey(p)} type="button" className={amberChip} onClick={() => onPick(slot, p)}>
            {label(p)}
          </button>
        ))}
        {chip("Someone else", () => onName(slot))}
        {(!problem.unsure || outside) && chip("New Player", () => onName(slot, true))}
      </>
    );
  } else if (problem.kind === "missing" || problem.kind === "twice") {
    fixes = chip(problem.kind === "missing" ? "Choose a Player" : "Change", () => onName(problem.slot));
  } else if (problem.kind === "score") {
    fixes = chip(problem.text === "Score missing" ? "Enter the score" : "Change the score", () => onScoreBox(problem.team));
  } else if (problem.kind === "duplicate") {
    fixes = duplicateActions;
  }

  return (
    <div className={`${warnBox} flex flex-wrap items-center gap-2`}>
      <p className="mr-auto">{text}</p>
      {fixes && <div className="flex flex-wrap gap-2">{fixes}</div>}
    </div>
  );
}
