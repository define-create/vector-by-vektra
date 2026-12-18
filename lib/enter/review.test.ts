/** The rules of the review (#41). Every name is made up. */

import type { DraftPlayer } from "./draft";
import {
  addMatch,
  choosePlayer,
  clearRefusals,
  fillNextSlot,
  firstProblemCard,
  isBlank,
  newNames,
  problemsOf,
  properName,
  refuse,
  setCardScore,
  setDropped,
  startReview,
  submitState,
  type ReadMatch,
  type ReadName,
  type Recorder,
  type Review,
} from "./review";

const ME: DraftPlayer = { kind: "me", name: "Alex" };
const p = (name: string): DraftPlayer => ({ kind: "player", id: `id-${name}`, name });
const isNew = (name: string): DraftPlayer => ({ kind: "new", name });

const ok = (player: DraftPlayer | string): ReadName => {
  const who = typeof player === "string" ? p(player) : player;
  return { written: who.name, player: who, unsure: false, guesses: [] };
};
const unsure = (written: string, ...guesses: string[]): ReadName => ({ written, player: null, unsure: true, guesses: guesses.map(p) });
const unknown = (written: string): ReadName => ({ written, player: null, unsure: false, guesses: [] });

const match = (a: ReadName, b: ReadName, c: ReadName, d: ReadName, s1: number | null = 11, s2: number | null = 7): ReadMatch => ({
  names: [a, b, c, d],
  scores: [s1, s2],
});
const clean = () => match(ok("Avery"), ok("Blake"), ok("Casey"), ok("Devon"));

const SCOREKEEPER: Recorder = { playerId: "id-Alex", name: "Alex", canRecordForOthers: true };
const PLAYER: Recorder = { ...SCOREKEEPER, canRecordForOthers: false };

const review = (matches: ReadMatch[], recorder = SCOREKEEPER) => startReview(matches, recorder);
const card = (r: Review, id: number) => r.cards.find((c) => c.id === id)!;
const lines = (r: Review, id = 1) => problemsOf(r, card(r, id)).map((x) => x.text);

describe("problem lines", () => {
  it("has none for a clean Match", () => {
    expect(lines(review([clean()]))).toEqual([]);
  });

  it.each<[string, ReadMatch, string[]]>([
    ["an unsure name", match(ok("Avery"), unsure("finn", "Finley"), ok("Casey"), ok("Devon")), ["Check “finn”"]],
    ["an unknown name", match(ok("Avery"), unknown("Reece"), ok("Casey"), ok("Devon")), ["“Reece” isn’t a Player here"]],
    ["a name that wasn't given", match(ok("Avery"), unknown(""), ok("Casey"), ok("Devon")), ["Player missing"]],
    ["several of them", match(ok("Avery"), unknown(""), unknown(""), ok("Devon")), ["2 Players missing"]],
    ["the same Player twice", match(ok("Avery"), ok("Blake"), ok("Avery"), ok("Devon")), ["Avery appears twice"]],
    ["the Recorder twice", match(ok(ME), ok("Blake"), ok(ME), ok("Devon")), ["You appear twice"]],
    ["a tie", match(ok("Avery"), ok("Blake"), ok("Casey"), ok("Devon"), 11, 11), ["Tied score 11–11"]],
    ["one score missing", match(ok("Avery"), ok("Blake"), ok("Casey"), ok("Devon"), 11, null), ["Score missing"]],
    ["a score of 0, which is fine", match(ok("Avery"), ok("Blake"), ok("Casey"), ok("Devon"), 11, 0), []],
    [
      "everything at once, names first",
      match(ok("Avery"), unsure("finn", "Finley"), ok("Avery"), unknown("sam"), null, null),
      ["Check “finn”", "“sam” isn’t a Player here", "Avery appears twice", "Score missing"],
    ],
  ])("names %s", (_what, m, expected) => {
    expect(lines(review([m]))).toEqual(expected);
  });

  it("points at the second of the two, and at the score that's missing", () => {
    const r = review([match(ok("Avery"), ok("Blake"), ok("Avery"), ok("Devon"), 11, null)]);
    expect(problemsOf(r, card(r, 1))).toMatchObject([{ kind: "twice", slot: 2 }, { kind: "score", team: 1 }]);
  });
});

describe("a Match the Recorder didn't play in", () => {
  const why = ["You didn’t play in this Match. Only a Scorekeeper or an Admin can record it."];

  it("says why a Player can't record it", () => {
    expect(lines(review([clean()], PLAYER))).toEqual(why);
    expect(lines(review([match(ok(ME), ok("Blake"), ok("Casey"), ok("Devon"))], PLAYER))).toEqual([]);
  });

  it("waits while a name is open, which may be the Recorder", () => {
    const r = review([match(ok("Avery"), unsure("al", "Alex"), ok("Casey"), ok("Devon"))], PLAYER);
    expect(lines(r)).toEqual(["Check “al”"]);
    expect(lines(choosePlayer(r, 1, 1, p("Blake")))).toEqual(why);
  });

  it("counts the Recorder's own Player found by search as them", () => {
    const r = choosePlayer(review([match(ok("Avery"), unknown("al"), ok("Casey"), ok("Devon"))], PLAYER), 1, 1, p("Alex"));
    expect(card(r, 1).names[1].player).toEqual(ME);
    expect(lines(r)).toEqual([]);
  });
});

describe("choosing a Player", () => {
  const twoSams = () =>
    review([
      match(ok("Avery"), unknown("sam"), ok("Casey"), ok("Devon")),
      match(ok("Blake"), ok("Emery"), unsure("Sam", "Samira"), ok("Devon")),
    ]);

  it("gives a confirmed new name to every card with that name", () => {
    const r = choosePlayer(twoSams(), 1, 1, isNew("Sam"));
    expect(card(r, 2).names[2].player).toEqual(isNew("Sam"));
    expect(submitState(r).label).toBe("Submit 2 Matches");
    expect(newNames(r)).toEqual([isNew("Sam")]);
  });

  it("does so when the name was corrected, and on a dropped card", () => {
    const r = choosePlayer(setDropped(twoSams(), 2, true), 1, 1, isNew("Samson"));
    expect(card(r, 2).names[2].player).toEqual(isNew("Samson"));
  });

  it("keeps an existing Player to the one card: two people may share a first name", () => {
    const r = choosePlayer(twoSams(), 1, 1, p("Samira"));
    expect(card(r, 2).names[2].player).toBeNull();
  });

  it("never puts the new Player twice in one Match", () => {
    const r = choosePlayer(review([match(unknown("sam"), unknown("sam"), ok("Casey"), ok("Devon"))]), 1, 0, isNew("Sam"));
    expect(lines(r)).toEqual(["“sam” isn’t a Player here"]);
  });
});

describe("dropping", () => {
  it("leaves the numbers alone, and Undo brings the card back as it was", () => {
    const start = review([match(ok("Avery"), unknown("sam"), ok("Casey"), ok("Devon")), clean()]);
    const r = setDropped(start, 1, true);
    expect(submitState(r)).toEqual({ kind: "ready", label: "Submit 1 Match" });
    expect(firstProblemCard(r)).toBeNull();
    expect(setDropped(r, 1, false)).toEqual(start);
  });

  it("has nothing to submit once every card is dropped", () => {
    expect(submitState(setDropped(review([clean()]), 1, true))).toEqual({ kind: "none", label: "No Matches to submit" });
  });
});

describe("+ Add a Match", () => {
  it("starts with the Recorder, or empty for someone who may record for Others", () => {
    expect(card(addMatch(review([], PLAYER)), 1).names.map((n) => n.player)).toEqual([ME, null, null, null]);
    expect(card(addMatch(review([])), 1).names.map((n) => n.player)).toEqual([null, null, null, null]);
  });

  it("is blank, not wrong, while it's being filled in, in order", () => {
    let r = addMatch(review([clean()]));
    expect(submitState(r)).toEqual({ kind: "fill", label: "Fill in the Match to submit" });
    expect(submitState(addMatch(r)).label).toBe("Fill in 2 Matches to submit");

    for (const name of ["Emery", "Finley", "Harper", "Jordan"]) r = fillNextSlot(r, 2, p(name));
    expect(card(r, 2).names.map((n) => n.player?.name)).toEqual(["Emery", "Finley", "Harper", "Jordan"]);
    r = setCardScore(r, 2, 0, 11);
    expect(isBlank(card(r, 2), problemsOf(r, card(r, 2)))).toBe(true);
    expect(submitState(setCardScore(r, 2, 1, 11))).toEqual({ kind: "fix", label: "Fix 1 Match to submit" });
    expect(submitState(setCardScore(r, 2, 1, 4))).toEqual({ kind: "ready", label: "Submit 2 Matches" });
  });
});

describe("the submit button", () => {
  it("counts the Matches to fix, and leads to the first one", () => {
    const r = addMatch(
      review([clean(), match(ok("Avery"), unknown("sam"), ok("Casey"), ok("Devon")), match(ok("Avery"), ok("Blake"), ok("Casey"), ok("Devon"), 9, 9)]),
    );
    expect(submitState(r)).toEqual({ kind: "fix", label: "Fix 3 Matches to submit" });
    expect(firstProblemCard(r)).toBe(2);
    expect(firstProblemCard(setDropped(r, 2, true))).toBe(3);
  });
});

describe("what the server refused", () => {
  const sent = () => setDropped(review([clean(), clean(), clean()]), 1, true);

  it("shows on its card, counted among the Matches sent", () => {
    const r = refuse(sent(), [{ index: 1, text: "Already recorded" }]);
    expect(lines(r, 2)).toEqual([]);
    expect(lines(r, 3)).toEqual(["Already recorded"]);
    expect(submitState(r).label).toBe("Fix 1 Match to submit");
  });

  it("goes when the card changes or another Event is chosen", () => {
    const r = refuse(sent(), [{ index: 1, text: "Already recorded" }]);
    expect(lines(setCardScore(r, 3, 1, 5), 3)).toEqual([]);
    expect(lines(clearRefusals(r), 3)).toEqual([]);
  });

  it("names the card it's the same as, until either one is dropped or changed", () => {
    const r = refuse(sent(), [{ index: 1, text: "Already recorded", sameAsIndex: 0 }]);
    expect(lines(r, 3)).toEqual(["Same as Match 2"]);
    expect(lines(setDropped(r, 2, true), 3)).toEqual([]);
    expect(lines(setDropped(setDropped(r, 2, true), 2, false), 3)).toEqual(["Same as Match 2"]);
    expect(lines(setCardScore(r, 2, 1, 5), 3)).toEqual([]);
  });
});

it("writes a dictated name with capitals, and leaves others alone", () => {
  expect(properName("sam de-vries")).toBe("Sam De-Vries");
  expect(properName("McKay")).toBe("McKay");
});
