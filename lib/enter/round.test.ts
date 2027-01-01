/**
 * A Round on Courts (#154): every court at once, for a Club's Scorekeepers and Admins. Every name
 * is made up.
 */

import type { DraftPlayer } from "./draft";
import {
  allScored,
  blankRound,
  clearSpot,
  fillSpot,
  glowingSpot,
  isOnRound,
  isUntouched,
  nextRound,
  roundFromUndone,
  roundQuestion,
  roundSavedLine,
  scoreCourt,
  scoredCount,
  startingCourts,
  switchRoundRecordingFor,
  toRoundBatch,
  withCourtCount,
  type Round,
} from "./round";

const player = (name: string): DraftPlayer => ({ kind: "player", id: `id-${name}`, name });
/** Fills the glowing spot with each name in turn. */
const fillAll = (round: Round, ...names: string[]) =>
  names.reduce((r, name) => fillSpot(r, glowingSpot(r, null)!, player(name)), round);

describe("how many courts a Round starts with", () => {
  it("is the Roster's Players ÷ 4, rounded down", () => {
    expect(startingCourts(12)).toBe(3);
    expect(startingCourts(14)).toBe(3);
    expect(startingCourts(8)).toBe(2);
  });

  it("is never below one court: an empty Roster, fewer than four, or no Event", () => {
    expect(startingCourts(0)).toBe(1);
    expect(startingCourts(3)).toBe(1);
    expect(startingCourts(null)).toBe(1);
  });
});

describe("− and +", () => {
  it("add an empty court at the end, or take the last one away, and − stops at one court", () => {
    const round = blankRound(1, 2, "me", "Riley");
    expect(withCourtCount(round, 3).courts).toHaveLength(3);
    expect(withCourtCount(round, 3).courts[2]!.slots).toEqual([null, null, null, null]);
    expect(withCourtCount(round, 1).courts).toHaveLength(1);
    expect(withCourtCount(round, 0).courts).toHaveLength(1);
  });

  it("follow the Roster only while the Round is untouched: nobody but you on a court, no score", () => {
    const round = blankRound(1, 2, "me", "Riley");
    expect(isUntouched(round)).toBe(true);
    expect(isUntouched(fillAll(round, "Jo Park"))).toBe(false);
  });

  it("keep you on Court 1", () => {
    const round = withCourtCount(blankRound(1, 3, "me", "Riley"), 1);
    expect(round.courts[0]!.slots[0]).toEqual({ kind: "me", name: "Riley" });
  });
});

describe("filling the courts", () => {
  it("glows the first empty spot, court by court, and after each pick the next one", () => {
    let round = blankRound(1, 2, "me", "Riley");
    expect(glowingSpot(round, null)).toEqual({ court: 0, slot: 1 });
    round = fillAll(round, "Jo Park", "Lee Ortiz", "Sam Rivera");
    expect(glowingSpot(round, null)).toEqual({ court: 1, slot: 0 });
    round = fillAll(round, "Kit Moss", "Max Hale", "Ash Dunn", "Bo Chen");
    expect(glowingSpot(round, null)).toBeNull();
    expect(round.courts[1]!.slots.map((p) => p?.name)).toEqual(["Kit Moss", "Max Hale", "Ash Dunn", "Bo Chen"]);
  });

  it("glows a tapped empty spot instead, while it's empty", () => {
    const round = blankRound(1, 2, "others", "Riley");
    expect(glowingSpot(round, { court: 1, slot: 2 })).toEqual({ court: 1, slot: 2 });
    const filled = fillSpot(round, { court: 1, slot: 2 }, player("Jo Park"));
    expect(glowingSpot(filled, { court: 1, slot: 2 })).toEqual({ court: 0, slot: 0 });
  });

  it("puts nobody on two spots: a Player on any court isn't picked again", () => {
    let round = fillAll(blankRound(1, 2, "others", "Riley"), "Jo Park");
    expect(isOnRound(round, "id-Jo Park")).toBe(true);
    round = fillSpot(round, { court: 1, slot: 0 }, player("Jo Park"));
    expect(round.courts[1]!.slots[0]).toBeNull();
  });

  it("clears a tapped name's spot, but never you", () => {
    let round = fillAll(blankRound(1, 1, "me", "Riley"), "Jo Park");
    round = clearSpot(round, { court: 0, slot: 1 });
    expect(round.courts[0]!.slots[1]).toBeNull();
    expect(clearSpot(round, { court: 0, slot: 0 }).courts[0]!.slots[0]).toEqual({ kind: "me", name: "Riley" });
  });
});

/** Round 1 on three courts, every spot filled. */
const threeFull = () =>
  fillAll(
    blankRound(1, 3, "me", "Riley"),
    ...["Jo Park", "Lee Ortiz", "Sam Rivera", "Kit Moss", "Max Hale", "Ash Dunn", "Bo Chen", "Cy Webb", "Dee Lowe", "Eli Fox", "Fay Moon"],
  );

describe("scoring the courts", () => {
  it("asks who's on each court, then for each score, until every court is scored", () => {
    expect(roundQuestion(blankRound(1, 3, "me", "Riley"))).toBe("Round 1");
    let round = threeFull();
    expect(roundQuestion(round)).toBe("Round 1 · tap each score");
    round = scoreCourt(scoreCourt(round, 0, [11, 7]), 1, [9, 11]);
    expect(scoredCount(round)).toBe(2);
    expect(allScored(round)).toBe(false);
    expect(roundQuestion(round)).toBe("Round 1 · tap each score");
    round = scoreCourt(round, 2, [11, 5]);
    expect(allScored(round)).toBe(true);
    expect(roundQuestion(round)).toBe("Round 1 · all scored");
    expect(round.courts.map((d) => d.scores)).toEqual([[11, 7], [9, 11], [11, 5]]);
  });

  it("doesn't count a court with a level score, or one with a spot cleared after its score", () => {
    let round = scoreCourt(threeFull(), 0, [11, 11]);
    expect(scoredCount(round)).toBe(0);
    round = clearSpot(scoreCourt(round, 1, [11, 7]), { court: 1, slot: 2 });
    expect(scoredCount(round)).toBe(0);
  });

  it("says what was saved: the Round and its Matches", () => {
    expect(roundSavedLine(threeFull())).toBe("Round 1 saved · 3 Matches");
    expect(roundSavedLine(blankRound(2, 1, "me", "Riley"))).toBe("Round 2 saved · 1 Match");
  });
});

describe("Recording for", () => {
  it("with Others, takes you off Court 1; with Me, puts you back in its first spot", () => {
    let round = fillAll(blankRound(1, 2, "me", "Riley"), "Jo Park");
    round = switchRoundRecordingFor(round, "others", "Riley");
    expect(round.courts[0]!.slots.map((p) => p?.name ?? null)).toEqual([null, "Jo Park", null, null]);
    round = fillSpot(round, { court: 0, slot: 0 }, player("Kit Moss"));
    round = switchRoundRecordingFor(round, "me", "Riley");
    expect(round.courts[0]!.slots.map((p) => p?.name ?? null)).toEqual(["Riley", "Jo Park", null, null]);
  });
});

describe("saving the Round", () => {
  it("sends every court's Match, Court 1 first, with you as yourself", () => {
    const round = scoreCourt(scoreCourt(scoreCourt(threeFull(), 0, [11, 7]), 1, [9, 11]), 2, [11, 5]);
    const batch = toRoundBatch(round, false);
    expect(batch).toHaveLength(3);
    expect(batch[0]).toEqual({
      team1: [{ me: true }, { playerId: "id-Jo Park" }],
      team2: [{ playerId: "id-Lee Ortiz" }, { playerId: "id-Sam Rivera" }],
      score: { team1: 11, team2: 7 },
      keep: false,
    });
    expect(batch[1]!.score).toEqual({ team1: 9, team2: 11 });
    expect(batch[2]!.team2).toEqual([{ playerId: "id-Eli Fox" }, { playerId: "id-Fay Moon" }]);
    expect(toRoundBatch(round, true).every((m) => m.keep)).toBe(true);
  });

  it("starts the next Round with the same number of courts, empty, you on Court 1", () => {
    const next = nextRound(threeFull(), "me", "Riley");
    expect(next.number).toBe(2);
    expect(next.courts).toHaveLength(3);
    expect(next.courts.flatMap((d) => d.slots).filter(Boolean)).toEqual([{ kind: "me", name: "Riley" }]);
  });

  it("after Undo, puts the Round back as it was saved, filled in and scored, Court 1 first", () => {
    const saved = (id: string, names: [string, string, string, string], score: [number, number], you = false) => ({
      id,
      team1: [
        { playerId: `id-${names[0]}`, name: names[0], you },
        { playerId: `id-${names[1]}`, name: names[1], you: false },
      ],
      team2: [
        { playerId: `id-${names[2]}`, name: names[2], you: false },
        { playerId: `id-${names[3]}`, name: names[3], you: false },
      ],
      score: { team1: score[0], team2: score[1] },
    });
    // Undo may answer in any order.
    const undone = [
      saved("m2", ["Kit Moss", "Max Hale", "Ash Dunn", "Bo Chen"], [9, 11]),
      saved("m1", ["Riley", "Jo Park", "Lee Ortiz", "Sam Rivera"], [11, 7], true),
    ];
    const round = roundFromUndone(1, ["m1", "m2"], undone, "Riley")!;
    expect(round.number).toBe(1);
    expect(round.courts[0]!.slots[0]).toEqual({ kind: "me", name: "Riley" });
    expect(round.courts[0]!.slots[1]).toEqual(player("Jo Park"));
    expect(round.courts[1]!.slots.map((p) => p?.name)).toEqual(["Kit Moss", "Max Hale", "Ash Dunn", "Bo Chen"]);
    expect(round.courts.map((d) => d.scores)).toEqual([[11, 7], [9, 11]]);
    expect(roundQuestion(round)).toBe("Round 1 · all scored");
  });

  it("can't put the Round back when Undo didn't answer with each of its Matches", () => {
    expect(roundFromUndone(1, ["m1", "m2"], [], "Riley")).toBeNull();
  });
});
