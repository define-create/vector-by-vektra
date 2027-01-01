/**
 * A Round on Courts (#154): every court at once, for a Club's Scorekeepers and Admins. Every name
 * is made up.
 */

import type { Draft, DraftPlayer } from "./draft";
import { playerKey } from "./round-fill";
import {
  allScored,
  blankRound,
  clearSpot,
  fillSpot,
  glowingSpot,
  isOnRound,
  isUntouched,
  moveToSpot,
  movesOnTap,
  nextRound,
  refillRound,
  roundFromUndone,
  roundQuestion,
  roundSavedLine,
  scoreCourt,
  scoredCount,
  sittingOutLine,
  startingCourts,
  switchRoundRecordingFor,
  toRoundBatch,
  undoneIntoRound,
  whoIsPlaying,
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

// ---------------------------------------------------------------------------
// The next Round fills itself (#155)
// ---------------------------------------------------------------------------

const names = (d: Draft) => d.slots.map((p) => p?.name ?? null);
/** A Match as Undo gives it back. */
const undoneMatch = (id: string, n: [string, string, string, string], score: [number, number], you = false) => ({
  id,
  team1: [
    { playerId: `id-${n[0]}`, name: n[0], you },
    { playerId: `id-${n[1]}`, name: n[1], you: false },
  ],
  team2: [
    { playerId: `id-${n[2]}`, name: n[2], you: false },
    { playerId: `id-${n[3]}`, name: n[3], you: false },
  ],
  score: { team1: score[0], team2: score[1] },
});
const courtNames = (r: Round) => r.courts.map(names);
const sittingOutNames = (r: Round) => (r.fill?.sittingOut ?? []).map((p) => p.name);
const GIL = player("Gil Hart");
const HAL = player("Hal Ives");
/** A random source that gives the same numbers each run. */
const seeded = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
/** Round 1 as saved: Riley & Jo beat Lee & Sam, Ash & Bo beat Kit & Max, Cy & Dee beat Eli & Fay. */
const roundOne = () => scoreCourt(scoreCourt(scoreCourt(threeFull(), 0, [11, 7]), 1, [9, 11]), 2, [11, 5]);
/** Round 2, with Gil and Hal sitting out Round 1. */
const roundTwo = () => nextRound(roundOne(), { sittingOut: [GIL, HAL], playing: [], random: seeded(1) });

describe("the next Round, filled by Winners up (#155)", () => {
  it("moves each court's winners up a court and its losers down, splits partners, and brings in who sat out on the last court", () => {
    const next = roundTwo();
    expect(next.number).toBe(2);
    expect(next.fill?.way).toBe("winners");
    expect(courtNames(next)).toEqual([
      ["Riley", "Ash Dunn", "Jo Park", "Bo Chen"],
      ["Lee Ortiz", "Cy Webb", "Sam Rivera", "Dee Lowe"],
      ["Kit Moss", "Gil Hart", "Max Hale", "Hal Ives"],
    ]);
    expect(next.courts[0]!.slots[0]).toEqual({ kind: "me", name: "Riley" });
    expect(next.courts.every((d) => d.scores.every((s) => s === null))).toBe(true);
    // The last court's losers sit out.
    expect(sittingOutNames(next)).toEqual(["Eli Fox", "Fay Moon"]);
  });

  it("keeps the last court's losers on it when nobody is waiting", () => {
    const next = nextRound(roundOne(), { sittingOut: [], playing: [], random: seeded(1) });
    expect(courtNames(next)[2]).toEqual(["Kit Moss", "Eli Fox", "Max Hale", "Fay Moon"]);
    expect(sittingOutNames(next)).toEqual([]);
    expect(sittingOutLine(next)).toBeNull();
  });

  it("says who plays first in the Round after", () => {
    expect(sittingOutLine(roundTwo())).toBe("Eli and Fay play first in Round 3.");
    const three = clearSpot(roundTwo(), { court: 0, slot: 2 });
    expect(sittingOutLine(three)).toBe("Jo, Eli and Fay play first in Round 3.");
    // Two with one first name are named in full.
    const twoJos = fillSpot(clearSpot(roundTwo(), { court: 0, slot: 2 }), { court: 0, slot: 2 }, player("Eli Fox"));
    const withJoLee = { ...twoJos, fill: { ...twoJos.fill!, sittingOut: [...twoJos.fill!.sittingOut, player("Jo Lee")] } };
    expect(sittingOutLine(withJoLee)).toBe("Jo Park, Fay Moon and Jo Lee play first in Round 3.");
  });

  it("brings a Player new to the Roster in on the last court, and leaves out one who's gone", () => {
    const next = roundTwo();
    const playing = [...whoIsPlaying(next).filter((p) => p.name !== "Jo Park"), player("Ivy Lane")];
    const refilled = refillRound(next, "winners", playing, seeded(1));
    expect(courtNames(refilled).flat()).not.toContain("Jo Park");
    expect(courtNames(refilled)[2]).toContain("Ivy Lane");
    expect(sittingOutNames(refilled)).toEqual(["Eli Fox", "Fay Moon"]);
  });

  it("leaves the last spots empty when there are fewer Players than spots", () => {
    const next = roundTwo();
    const playing = whoIsPlaying(next).filter((p) => !["Kit Moss", "Gil Hart", "Max Hale", "Eli Fox", "Fay Moon", "Hal Ives"].includes(p.name));
    const refilled = refillRound(next, "winners", playing, seeded(1));
    expect(courtNames(refilled)[2]!.filter(Boolean)).toHaveLength(0);
    expect(courtNames(refilled).flat().filter(Boolean)).toHaveLength(8);
    expect(sittingOutNames(refilled)).toEqual([]);
    expect(glowingSpot(refilled, null)).toEqual({ court: 2, slot: 0 });
    // That spot glows by itself: a name tapped on another court clears, rather than moving there.
    expect(movesOnTap(refilled, null, { court: 0, slot: 1 })).toBe(false);
    expect(movesOnTap(refilled, { court: 2, slot: 0 }, { court: 0, slot: 1 })).toBe(true);
  });

  it("makes a new name the Player its save made", () => {
    const withNew = fillSpot(clearSpot(threeFull(), { court: 2, slot: 3 }), { court: 2, slot: 3 }, { kind: "new", name: "Ivy Lane" });
    const saved = scoreCourt(scoreCourt(scoreCourt(withNew, 0, [11, 7]), 1, [9, 11]), 2, [11, 5]);
    const next = nextRound(saved, { sittingOut: [], playing: [], made: [{ id: "p-ivy", displayName: "Ivy Lane" }], random: seeded(1) });
    expect(next.courts.flatMap((d) => d.slots)).toContainEqual({ kind: "player", id: "p-ivy", name: "Ivy Lane" });
  });
});

describe("sitting out in turn (#155)", () => {
  it("sits out those who have sat out least, ties going to the last court's losers, and never who sat out the Round before", () => {
    // Round 2: Riley & Ash beat Jo & Bo, Sam & Dee beat Lee & Cy, Max & Hal beat Kit & Gil.
    const two = scoreCourt(scoreCourt(scoreCourt(roundTwo(), 0, [11, 7]), 1, [7, 11]), 2, [5, 11]);
    const three = nextRound(two, { sittingOut: two.fill!.sittingOut, playing: [], random: seeded(1) });
    // Gil lost on the last court but sat out Round 1: Kit, then Cy off the court above, sit out.
    expect(sittingOutNames(three)).toEqual(["Cy Webb", "Kit Moss"]);
    // Eli and Fay, who sat out Round 2, play first.
    expect(courtNames(three)[2]).toEqual(["Lee Ortiz", "Fay Moon", "Eli Fox", "Gil Hart"]);
    expect(sittingOutLine(three)).toBe("Cy and Kit play first in Round 4.");
  });

  it("never sits you out, even off the last court", () => {
    const one = scoreCourt(fillAll(blankRound(1, 1, "me", "Riley"), "Jo Park", "Lee Ortiz", "Sam Rivera"), 0, [5, 11]);
    const two = nextRound(one, { sittingOut: [player("Kit Moss"), player("Max Hale")], playing: [], random: seeded(1) });
    expect(courtNames(two)).toEqual([["Lee Ortiz", "Max Hale", "Kit Moss", "Riley"]]);
    expect(sittingOutNames(two)).toEqual(["Sam Rivera", "Jo Park"]);
  });
});

describe("Shuffle and Same (#155)", () => {
  const partners = (r: Round | Draft[]) =>
    ("courts" in r ? r.courts : r).flatMap((d) => [
      [d.slots[0]?.name, d.slots[1]?.name].sort().join(" & "),
      [d.slots[2]?.name, d.slots[3]?.name].sort().join(" & "),
    ]);

  it("Shuffle fills the courts with new partners, at random, and still sits out in turn", () => {
    const shuffled = refillRound(roundTwo(), "shuffle", undefined, seeded(7));
    expect(shuffled.fill?.way).toBe("shuffle");
    expect(courtNames(shuffled).flat().sort()).toEqual(courtNames(roundTwo()).flat().sort());
    expect(sittingOutNames(shuffled)).toEqual(["Eli Fox", "Fay Moon"]);
    const before = partners(roundOne());
    expect(partners(shuffled).filter((p) => before.includes(p))).toEqual([]);
    expect(courtNames(refillRound(roundTwo(), "shuffle", undefined, seeded(99)))).not.toEqual(courtNames(shuffled));
  });

  it("Same keeps each court's four as they were, and who sat out still sits out", () => {
    const same = refillRound(roundTwo(), "same", undefined, seeded(1));
    expect(courtNames(same)).toEqual(courtNames(roundOne()));
    expect(same.courts.every((d) => d.scores.every((s) => s === null))).toBe(true);
    expect(sittingOutNames(same)).toEqual(["Gil Hart", "Hal Ives"]);
  });

  it("switching back to Winners up fills the courts again", () => {
    const back = refillRound(refillRound(roundTwo(), "same", undefined, seeded(1)), "winners", undefined, seeded(1));
    expect(courtNames(back)).toEqual(courtNames(roundTwo()));
    expect(sittingOutNames(back)).toEqual(["Eli Fox", "Fay Moon"]);
  });
});

describe("changing the courts after the fill (#155)", () => {
  const jo = { court: 0, slot: 2 };

  it("clears a tapped name's spot, and that Player sits out, first", () => {
    const cleared = clearSpot(roundTwo(), jo);
    expect(cleared.courts[0]!.slots[2]).toBeNull();
    expect(sittingOutNames(cleared)).toEqual(["Jo Park", "Eli Fox", "Fay Moon"]);
    expect(glowingSpot(cleared, jo)).toEqual(jo);
  });

  it("puts a Player sitting out in the glowing spot, and they no longer sit out", () => {
    const filled = fillSpot(clearSpot(roundTwo(), jo), jo, player("Eli Fox"));
    expect(filled.courts[0]!.slots[2]).toEqual(player("Eli Fox"));
    expect(sittingOutNames(filled)).toEqual(["Jo Park", "Fay Moon"]);
  });

  it("moves a Player from another court into the glowing spot, their old spot empty to glow next", () => {
    const lee = { court: 1, slot: 0 };
    const moved = moveToSpot(clearSpot(roundTwo(), jo), jo, lee);
    expect(moved.courts[0]!.slots[2]).toEqual(player("Lee Ortiz"));
    expect(moved.courts[1]!.slots[0]).toBeNull();
    expect(glowingSpot(moved, lee)).toEqual(lee);
    expect(sittingOutNames(moved)).toEqual(["Jo Park", "Eli Fox", "Fay Moon"]);
  });

  it("after Today's Undo on Round 3, brings back Round 2 still filled, who sat out it sitting out again", () => {
    const two = scoreCourt(scoreCourt(scoreCourt(roundTwo(), 0, [11, 7]), 1, [7, 11]), 2, [5, 11]);
    const three = nextRound(two, { sittingOut: two.fill!.sittingOut, playing: [], random: seeded(1) });
    const back = roundFromUndone(2, ["m1"], [undoneMatch("m1", ["Riley", "Ash Dunn", "Jo Park", "Bo Chen"], [11, 7], true)], "Riley")!;
    const undone = undoneIntoRound(three, back);
    expect(undone.number).toBe(2);
    expect(undone.courts).toHaveLength(3);
    expect(sittingOutNames(undone)).toEqual(["Eli Fox", "Fay Moon"]);
    // Their turn comes off the counts until Round 2 is saved again; Gil's and Hal's from Round 1 stay.
    expect(undone.fill!.satOut).toEqual({ [playerKey(GIL)]: 1, [playerKey(HAL)]: 1, [playerKey(player("Eli Fox"))]: 0, [playerKey(player("Fay Moon"))]: 0 });
    // Back to Round 1, it's Round 1 again.
    expect(undoneIntoRound(roundTwo(), { ...back, number: 1 }).fill).toBeNull();
  });

  it("never clears you, wherever the fill put you", () => {
    const one = scoreCourt(fillAll(blankRound(1, 1, "me", "Riley"), "Jo Park", "Lee Ortiz", "Sam Rivera"), 0, [5, 11]);
    const two = nextRound(one, { sittingOut: [], playing: [], random: seeded(1) });
    const you = { court: 0, slot: two.courts[0]!.slots.findIndex((p) => p?.kind === "me") };
    expect(you.slot).toBeGreaterThan(0);
    expect(clearSpot(two, you)).toEqual(two);
  });

  it("with Recording for switched, takes you off or puts you back in Court 1's first spot, whoever was there sitting out", () => {
    const others = switchRoundRecordingFor(roundTwo(), "others", "Riley");
    expect(courtNames(others)[0]).toEqual([null, "Ash Dunn", "Jo Park", "Bo Chen"]);
    const eliIn = fillSpot(others, { court: 0, slot: 0 }, player("Eli Fox"));
    const back = switchRoundRecordingFor(eliIn, "me", "Riley");
    expect(courtNames(back)[0]).toEqual(["Riley", "Ash Dunn", "Jo Park", "Bo Chen"]);
    expect(sittingOutNames(back)).toEqual(["Eli Fox", "Fay Moon"]);
    // Your name arriving doesn't move you.
    const renamed = switchRoundRecordingFor(roundTwo(), "me", "Riley Chen");
    expect(renamed.courts[0]!.slots[0]).toEqual({ kind: "me", name: "Riley Chen" });
  });
});
