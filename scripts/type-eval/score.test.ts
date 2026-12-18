/**
 * @jest-environment node
 *
 * The scoring and the test set of the Type accuracy eval (#43). The eval itself
 * calls the real model and isn't part of this run: see run.ts.
 */

import type { ReadMatch, ReadName } from "@/lib/enter/review";
import { checkReply } from "@/lib/reading/check-reply";
import { CLUB, ENTRIES } from "./entries";
import { clubPeople, parseExpected, readText, scoreEntry, summarise, type ExpectedMatch, type ExpectedName } from "./score";

const people = clubPeople(CLUB);
const person = (name: string) => people.find((p) => p.player.name === name)!.player;
const expect1 = (text: string) => parseExpected(text, CLUB);

const is = (name: string): ReadName => ({ written: name, player: person(name), unsure: false, guesses: [] });
const asks = (written: string, ...guesses: string[]): ReadName => ({
  written,
  player: null,
  unsure: guesses.length > 0,
  guesses: guesses.map(person),
});
const nobody: ReadName = { written: "", player: null, unsure: false, guesses: [] };
const read = (names: ReadName[], a: number | null, b: number | null) => ({ names, scores: [a, b] }) as ReadMatch;

/** The best possible reading of an expected Match. */
function perfect(m: ExpectedMatch): ReadMatch {
  const name = (n: ExpectedName): ReadName => {
    if (n.kind === "player") return is(n.name);
    if (n.kind === "ask") return asks("someone", ...n.among);
    return n.kind === "new" ? asks(n.name) : nobody;
  };
  return read(m.teams.flatMap((t) => t.names.map(name)), m.teams[0].score, m.teams[1].score);
}

const BLAKE = "Blake Turner";
const CASEY = "Casey Nolan";
const DREW = "Drew Whitfield";
const PRIYA = "Priya Raman";
const FOUR = [is(BLAKE), is(CASEY), is(DREW), is(PRIYA)];
const MATCH = expect1("Blake & Casey 11-7 Drew & Priya");
const one = (expected: ExpectedMatch, got: ReadMatch) => scoreEntry([expected], [got])[0]!;

describe("the test set", () => {
  it("has 100 different texts", () => {
    expect(ENTRIES).toHaveLength(100);
    expect(new Set(ENTRIES.map((e) => e.text)).size).toBe(100);
  });

  it("covers dictation errors, nicknames, shared names and missing names", () => {
    const count = (kind: string) => ENTRIES.filter((e) => e.kind === kind).length;
    for (const kind of ["dictation", "nickname", "shared name", "missing name"]) expect(count(kind)).toBeGreaterThanOrEqual(8);
  });

  it.each(ENTRIES.map((e, i) => [i + 1, e] as const))("entry %i: a perfect reading needs no change", (_, e) => {
    const expected = e.expected.map(expect1);
    const result = scoreEntry(expected, expected.map(perfect));
    expect(result).toHaveLength(expected.length);
    expect(result.every((m) => m.unchanged && m.wrongNames === 0)).toBe(true);
    // Nobody plays twice in a Match.
    for (const m of expected) {
      const names = m.teams.flatMap((t) => t.names).flatMap((n) => (n.kind === "player" ? [n.name] : []));
      expect(new Set(names).size).toBe(names.length);
    }
  });
});

describe("an expected Match", () => {
  it.each([
    ["a name nobody has", "Nobody & Casey 11-7 Drew & Priya"],
    ["a name two Players share, without “?”", "Chris & Casey 11-7 Drew & Priya"],
    ["“?” on a name only one Player has", "Blake? & Casey 11-7 Drew & Priya"],
    ["a new name that's listed", "+Blake & Casey 11-7 Drew & Priya"],
    ["no score", "Blake & Casey beat Drew & Priya"],
  ])("can't have %s", (_, text) => {
    expect(() => expect1(text)).toThrow();
  });
});

describe("one Match", () => {
  it("is right whichever way round it's read", () => {
    const turned = read([is(PRIYA), is(DREW), is(CASEY), is(BLAKE)], 7, 11);
    for (const got of [read(FOUR, 11, 7), turned]) {
      expect(one(MATCH, got)).toMatchObject({ unchanged: true, ready: true, wrongNames: 0, names: 4 });
    }
  });

  it("needs a change when the scores are turned around, missing or wrong", () => {
    for (const [a, b] of [[7, 11], [11, null], [11, 8]] as const) {
      expect(one(MATCH, read(FOUR, a, b))).toMatchObject({ unchanged: false, wrongNames: 0 });
    }
  });

  it("needs a change when Players are in the wrong Teams", () => {
    expect(one(MATCH, read([is(BLAKE), is(DREW), is(CASEY), is(PRIYA)], 11, 7))).toMatchObject({
      unchanged: false,
      wrongNames: 2,
    });
  });

  it("tells a wrong name from one that was flagged", () => {
    const wrong = read([is("Marcus Bell"), ...FOUR.slice(1)], 11, 7);
    const flagged = read([asks("blake", BLAKE), ...FOUR.slice(1)], 11, 7);
    expect(one(MATCH, wrong)).toMatchObject({ unchanged: false, wrongNames: 1 });
    expect(one(MATCH, flagged)).toMatchObject({ unchanged: false, wrongNames: 0 });
  });

  it("wants a shared name flagged, with everyone it fits", () => {
    const open = expect1("Chris? & Casey 11-7 Drew & Priya");
    const first = (n: ReadName) => one(open, read([n, ...FOUR.slice(1)], 11, 7));
    expect(first(asks("Chris", "Chris Moreno", "Chris Lang"))).toMatchObject({ unchanged: true, ready: false, wrongNames: 0 });
    expect(first(asks("Chris", "Chris Lang"))).toMatchObject({ unchanged: false, wrongNames: 0 });
    expect(first(is("Chris Lang"))).toMatchObject({ unchanged: false, wrongNames: 1 });
  });

  it("wants an unlisted name called new, as it's written", () => {
    const fresh = expect1("+Quentin & Casey 11-7 Drew & Priya");
    const first = (n: ReadName) => one(fresh, read([n, ...FOUR.slice(1)], 11, 7));
    expect(first(asks("quentin"))).toMatchObject({ unchanged: true, ready: false });
    expect(first(asks("Quentin", BLAKE))).toMatchObject({ unchanged: false, wrongNames: 0 });
    expect(first(asks("Quinn"))).toMatchObject({ unchanged: false });
    expect(first(is(BLAKE))).toMatchObject({ unchanged: false, wrongNames: 1 });
  });

  it("wants nobody put where nobody is named", () => {
    const short = expect1("Blake & Casey 11-7 Drew & _");
    expect(one(short, read([...FOUR.slice(0, 3), nobody], 11, 7))).toMatchObject({ unchanged: true, names: 3 });
    expect(one(short, read(FOUR, 11, 7))).toMatchObject({ unchanged: false, wrongNames: 1 });
  });
});

describe("a round", () => {
  const second = expect1("Marcus & Gwen 11-9 Owen & Ravi");
  const third = expect1("Naomi & Yuki 4-11 Wei & Hannah");

  it("doesn't let a missed Match shift the others", () => {
    const result = scoreEntry([MATCH, second, third], [perfect(MATCH), perfect(third)]);
    expect(result.map((m) => m.unchanged)).toEqual([true, false, true]);
    expect(result[1]).toMatchObject({ read: null, wrongNames: 0, names: 4 });
  });

  it("counts a Match that isn't in the text as a change, and its names as wrong", () => {
    const result = scoreEntry([MATCH, third], [perfect(MATCH), perfect(second), perfect(third)]);
    expect(result.map((m) => m.unchanged)).toEqual([true, false, true]);
    expect(result[1]).toMatchObject({ expected: null, wrongNames: 4 });
    expect(scoreEntry([], [perfect(MATCH)])).toMatchObject([{ expected: null, unchanged: false }]);
  });

  it("counts every Match as missed when nothing was read", () => {
    expect(scoreEntry([MATCH, second], []).map((m) => [m.unchanged, m.read])).toEqual([[false, null], [false, null]]);
    expect(scoreEntry([], [])).toEqual([]);
  });
});

describe("the bar", () => {
  const right = one(MATCH, perfect(MATCH));
  const changed = one(MATCH, read(FOUR, 11, 8));
  const wrong = one(MATCH, read([is("Marcus Bell"), ...FOUR.slice(1)], 11, 7));
  const times = <T,>(n: number, m: T): T[] => Array.from({ length: n }, () => m);

  it("is met from 90% of Matches", () => {
    expect(summarise([...times(90, right), ...times(10, changed)])).toMatchObject({ unchanged: 90, passed: true });
    expect(summarise([...times(89, right), ...times(11, changed)]).passed).toBe(false);
  });

  it("allows at most 1 wrong name in 100", () => {
    expect(summarise([...times(96, right), ...times(4, wrong)])).toMatchObject({ names: 400, wrongNames: 4, passed: true });
    expect(summarise([...times(95, right), ...times(5, wrong)]).passed).toBe(false);
  });

  it("isn't met by nothing", () => {
    expect(summarise([]).passed).toBe(false);
  });
});

it("scores what the endpoint's own reply checks let through", () => {
  const keyOf = (name: string) => people.find((p) => p.player.name === name)!.key;
  const name = (written: string, full: string) => ({ written, id: keyOf(full), sure: true, guesses: [] });
  const reply = {
    matches: [
      {
        team1: { player1: name("Chris", "Chris Lang"), player2: name("Alex", "Alex Rivera"), score: 11 },
        team2: { player1: name("Casey", CASEY), player2: name("Drew", DREW), score: 7 },
      },
    ],
  };
  const [got] = checkReply(reply, people)!;
  expect(readText(got!)).toBe("“Chris”?(Chris Lang|Chris Moreno) & Alex Rivera 11-7 Casey Nolan & Drew Whitfield");
  expect(one(expect1("Chris? & me 11-7 Casey & Drew"), got!).unchanged).toBe(true);
});
