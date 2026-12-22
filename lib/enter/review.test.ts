/** The rules of the review (#41, #42). Every name is made up. */

import type { DraftPlayer } from "./draft";
import {
  addMatch,
  choosePlayer,
  fillNextSlot,
  firstProblemCard,
  isBlank,
  isKept,
  keep,
  lastPlayedText,
  matchesToCheck,
  newNames,
  noteEarlier,
  problemsOf,
  properName,
  refuse,
  setCardScore,
  setDropped,
  setEvent,
  startReview,
  submitState,
  swapPlayers,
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
const QUINN_PLAYED = { at: "2025-03-04T01:00:00.000Z", event: "Tuesday Ladder" };
/** A name only Players outside the Roster and recent Players have. */
const outsider = (written: string): ReadName => ({
  written,
  player: null,
  unsure: true,
  guesses: [p("Quinn")],
  outside: { "id-Quinn": QUINN_PLAYED },
});

const match = (a: ReadName, b: ReadName, c: ReadName, d: ReadName, s1: number | null = 11, s2: number | null = 7): ReadMatch => ({
  names: [a, b, c, d],
  scores: [s1, s2],
});
const clean = () => match(ok("Avery"), ok("Blake"), ok("Casey"), ok("Devon"));

const scored = (s1: number, s2: number): ReadMatch => ({ ...clean(), scores: [s1, s2] });

const SCOREKEEPER: Recorder = { playerId: "id-Alex", name: "Alex", canRecordForOthers: true };
const PLAYER: Recorder = { ...SCOREKEEPER, canRecordForOthers: false };

const review = (matches: ReadMatch[], recorder = SCOREKEEPER) => startReview(matches, recorder, "Sat Social");
const card = (r: Review, id: number) => r.cards.find((c) => c.id === id)!;
const lines = (r: Review, id = 1) => problemsOf(r, card(r, id)).map((x) => x.text);

describe("problem lines", () => {
  it("has none for a clean Match", () => {
    expect(lines(review([clean()]))).toEqual([]);
  });

  it.each<[string, ReadMatch, string[]]>([
    ["an unsure name", match(ok("Avery"), unsure("finn", "Finley"), ok("Casey"), ok("Devon")), ["Check “finn”"]],
    ["an unknown name", match(ok("Avery"), unknown("Reece"), ok("Casey"), ok("Devon")), ["“Reece” isn’t a Player here"]],
    [
      "a name only Players elsewhere in the Club have",
      match(ok("Avery"), outsider("quinn"), ok("Casey"), ok("Devon")),
      ["“quinn” isn’t on the Roster or among recent Players"],
    ],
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

  it("gives a Player found elsewhere in the Club to every card where the same name found them", () => {
    const r = choosePlayer(
      review([
        match(ok("Avery"), outsider("Quinn"), ok("Casey"), ok("Devon")),
        match(ok("Blake"), ok("Emery"), outsider("quinn"), ok("Devon")),
        match(ok("Blake"), ok("Emery"), unsure("Quinn", "Quinn"), ok("Devon")),
      ]),
      1,
      1,
      p("Quinn"),
    );
    expect(card(r, 2).names[2].player).toEqual(p("Quinn"));
    expect(card(r, 3).names[2].player).toBeNull(); // not found the same way: the Recorder says
  });

  it("never puts the new Player twice in one Match", () => {
    const r = choosePlayer(review([match(unknown("sam"), unknown("sam"), ok("Casey"), ok("Devon"))]), 1, 0, isNew("Sam"));
    expect(lines(r)).toEqual(["“sam” isn’t a Player here"]);
  });
});

describe("swapping two Players", () => {
  it("changes the Teams, keeps the scores, and takes back Keep and what the server refused", () => {
    const refused = refuse(review([clean()]), [{ index: 0, text: "No" }]);
    const r = swapPlayers(refused, 1, 1, 2);
    expect(card(r, 1).names.map((n) => n.player?.name)).toEqual(["Avery", "Casey", "Blake", "Devon"]);
    expect(card(r, 1).scores).toEqual([11, 7]);
    expect(lines(r)).toEqual([]);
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
  const sent = () => setDropped(review([clean(), scored(11, 3), scored(11, 9)]), 1, true);

  it("shows on its card, counted among the Matches sent", () => {
    const r = refuse(sent(), [{ index: 1, text: "Not found" }]);
    expect(lines(r, 2)).toEqual([]);
    expect(lines(r, 3)).toEqual(["Not found"]);
    expect(submitState(r).label).toBe("Fix 1 Match to submit");
  });

  it("goes when the card changes", () => {
    const r = refuse(sent(), [{ index: 1, text: "Not found" }]);
    expect(lines(setCardScore(r, 3, 1, 5), 3)).toEqual([]);
  });

  it("names the card only the server knew was the same, until either one is dropped, changed or kept", () => {
    const r = refuse(sent(), [{ index: 1, sameAsIndex: 0 }]);
    expect(lines(r, 3)).toEqual(["Same as Match 2."]);
    expect(lines(setDropped(r, 2, true), 3)).toEqual([]);
    expect(lines(setDropped(setDropped(r, 2, true), 2, false), 3)).toEqual(["Same as Match 2."]);
    expect(lines(setCardScore(r, 2, 1, 5), 3)).toEqual([]);
    expect(lines(keep(r, 3), 3)).toEqual([]);
  });
});

describe("probable duplicates", () => {
  const earlier = (id = "m1") => ({
    id,
    matchDate: new Date().toISOString(),
    event: null,
    recordedBy: "Gray",
    recordedByYou: false,
  });
  /** The server found an earlier Match for this card. */
  const found = (r: Review, id = 1, matchId = "m1") => {
    const { key } = matchesToCheck({ ...r, cards: [card(r, id)] })[0]!;
    return noteEarlier(r, [{ key, existing: earlier(matchId) }]);
  };
  const kept = (r: Review, id = 1) => isKept(r, card(r, id));

  it("names who recorded the earlier Match and when, and stops the submit until it's decided", () => {
    const r = found(review([clean(), scored(11, 3)]));
    expect(lines(r)).toEqual([expect.stringMatching(/^Gray already recorded this Match today at /)]);
    expect(submitState(r)).toEqual({ kind: "fix", label: "Fix 1 Match to submit" });
    expect(firstProblemCard(r)).toBe(1);

    expect(submitState(setDropped(r, 1, true)).label).toBe("Submit 1 Match");
    expect(submitState(keep(r, 1)).label).toBe("Submit 2 Matches");
    expect([kept(r), kept(keep(r, 1)), kept(keep(r, 1), 2)]).toEqual([false, true, false]);
  });

  it("shows on the card the server refused when submitting", () => {
    const r = refuse(setDropped(review([clean(), scored(11, 3), scored(11, 9)]), 1, true), [{ index: 1, existing: earlier() }]);
    expect([lines(r, 2).length, lines(r, 3).length]).toEqual([0, 1]);
  });

  it("goes when the card changes, comes back with the same Match, and then asks again", () => {
    const r = keep(found(review([clean()])), 1);
    const changed = setCardScore(r, 1, 1, 5);
    expect(lines(changed)).toEqual([]);
    expect(kept(changed)).toBe(false);
    expect(lines(setCardScore(changed, 1, 1, 7))).toHaveLength(1);
  });

  it("counts under its own Event only, and Keep covers just the Match it was said about", () => {
    const r = keep(found(review([clean()])), 1);
    const elsewhere = setEvent(r, "Tuesday Ladder");
    expect(lines(elsewhere)).toEqual([]);
    expect(kept(elsewhere)).toBe(false);
    expect(kept(setEvent(elsewhere, "Sat Social"))).toBe(true);
    expect(lines(found(elsewhere, 1, "m1"))).toEqual([]);
    expect(lines(found(elsewhere, 1, "m2"))).toHaveLength(1);
  });

  it("flags the later of two cards that match, whichever Team comes first", () => {
    const turned = match(ok("Devon"), ok("Casey"), ok("Blake"), ok("Avery"), 7, 11);
    const r = review([clean(), turned, match(ok("Devon"), ok("Casey"), ok("Blake"), ok("Avery"), 11, 7)]);
    expect([1, 2, 3].map((id) => lines(r, id))).toEqual([[], ["Same as Match 1."], []]);
    expect(lines(setDropped(r, 1, true), 2)).toEqual([]);
    expect(lines(setCardScore(r, 1, 1, 5), 2)).toEqual([]);
    expect(kept(keep(r, 2), 2)).toBe(true);
    expect(kept(setDropped(keep(r, 2), 1, true), 2)).toBe(false);
  });

  it("counts a confirmed new name, and the Recorder found by search, as the same Player in both", () => {
    const withNew = () => match(ok(ME), unknown("sam"), ok("Casey"), ok("Devon"));
    expect(lines(choosePlayer(review([withNew(), withNew()]), 1, 1, isNew("Sam")), 2)).toEqual(["Same as Match 1."]);
    const searched = match(ok("Alex"), ok("Blake"), ok("Casey"), ok("Devon"));
    expect(lines(review([match(ok(ME), ok("Blake"), ok("Casey"), ok("Devon")), searched]), 2)).toEqual(["Same as Match 1."]);
  });

  it("says both on one line, and asks again about an earlier Match found after Keep", () => {
    const twice = review([clean(), clean()]);
    expect(lines(found(twice), 2)).toEqual([expect.stringMatching(/^Same as Match 1\. Gray already recorded this Match today/)]);
    const later = found(keep(twice, 2));
    expect(lines(later, 2)).toEqual([expect.stringMatching(/^Gray already/)]);
    expect(kept(later, 2)).toBe(false);
  });

  it("asks the server about each complete Match once, and nothing until the Event is known", () => {
    const open = match(ok("Avery"), unknown("sam"), ok("Casey"), ok("Devon"));
    const r = setDropped(review([clean(), clean(), open, scored(9, 9), scored(11, 3)]), 5, true);
    expect(matchesToCheck(r).map((m) => m.draft.scores)).toEqual([[11, 7]]);
    expect(matchesToCheck(setDropped(r, 5, false))).toHaveLength(2);
    expect(matchesToCheck(setEvent(r, undefined))).toEqual([]);
    expect(matchesToCheck(setEvent(r, null))).toHaveLength(1);
    expect(matchesToCheck(review([clean()], PLAYER))).toEqual([]); // not theirs to record
  });
});

it("writes a dictated name with capitals, and leaves others alone", () => {
  expect(properName("sam de-vries")).toBe("Sam De-Vries");
  expect(properName("McKay")).toBe("McKay");
});

describe("when a Player last played", () => {
  const now = new Date("2026-12-22T15:00:00.000Z");
  it("gives the date, with the year when it was another year, and the Event", () => {
    expect(lastPlayedText(QUINN_PLAYED, now)).toBe("last played Mar 3, 2025 · Tuesday Ladder");
    expect(lastPlayedText({ at: "2026-12-04T01:00:00.000Z", event: null }, now)).toBe("last played Dec 3");
  });
  it("says when they have no Matches", () => {
    expect(lastPlayedText(null, now)).toBe("no Matches yet");
  });
});
