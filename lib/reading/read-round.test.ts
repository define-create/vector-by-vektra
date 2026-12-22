/**
 * @jest-environment node
 *
 * Reading a typed round (#41). Every name is made up.
 */

import type { DraftPlayer } from "@/lib/enter/draft";
import { readRound, whoIs, type OutsidePlayer } from "./read-round";

const read = (text: string) => {
  const result = readRound(text);
  return result.ok ? result.matches.map((m) => `${m.names.join(" ")} ${m.scores.map((s) => s ?? "?").join("-")}`) : result.error;
};

describe("reading the text", () => {
  it.each([
    ["me & Blake defeated Casey & Devon 11-7", "me Blake Casey Devon 11-7"],
    ["Alex and Blake beat Casey and Devon 11-7 #League", "Alex Blake Casey Devon 11-7"],
    ["Alex & Blake d. Casey & Devon, 15-13 great game!", "Alex Blake Casey Devon 15-13"],
    ["Alex Reed and Dee Dee Cole won against Casey & Devon 11-0", "Alex Reed Dee Dee Cole Casey Devon 11-0"],
  ])("reads “%s”", (text, match) => {
    expect(read(text)).toEqual([match]);
  });

  it.each(["11-7", "7-11"])("gives the winning Team the higher score, also after “lost to”: %s", (score) => {
    expect(read(`Alex & Blake lost to Casey & Devon ${score}`)).toEqual(["Alex Blake Casey Devon 7-11"]);
    expect(read(`Alex & Blake beat Casey & Devon ${score}`)).toEqual(["Alex Blake Casey Devon 11-7"]);
  });

  it("reads one Match per line, skipping empty lines", () => {
    expect(read("Alex & Blake beat Casey & Devon 11-7\r\n\n  Emery & Finley fell to Gray & Harper 11-9\n")).toEqual([
      "Alex Blake Casey Devon 11-7",
      "Emery Finley Gray Harper 9-11",
    ]);
  });

  it("reads several Matches on one line", () => {
    const first = "Alex & Blake beat Casey & Devon 11-7";
    const second = "Andy & Finley beat Gray & Harper 11-9";
    for (const between of [", ", ". ", " ", " and ", ", then ", " #League, "]) {
      expect(read(first + between + second)).toEqual(["Alex Blake Casey Devon 11-7", "Andy Finley Gray Harper 11-9"]);
    }
  });

  it("leaves a score over 99 to fill in", () => {
    expect(read("Alex & Blake beat Casey & Devon 117-9")).toEqual(["Alex Blake Casey Devon ?-9"]);
  });

  it.each([
    ["no verb", "Alex & Blake Casey & Devon 11-7", /^Couldn't find a match verb/],
    ["no score", "Alex & Blake beat Casey & Devon", /^Couldn't find a score/],
    ["one name on a Team", "Alex beat Casey & Devon 11-7", /^Couldn't parse Team 1/],
    ["a second score without names", "Alex & Blake beat Casey & Devon 11-7, 8-11", /^Each score is its own Match/],
    ["a second Match without a score", "Alex & Blake beat Casey & Devon 11-7, Emery & Finley beat Gray & Harper", /^Couldn't find a score/],
    ["a line that isn't a Match", "Alex & Blake beat Casey & Devon 11-7\n\nEmery beat Gray & Harper 11-9", /^Line 3: Couldn't parse Team 1/],
  ])("says what's wrong, leaving nothing out: %s", (_, text, error) => {
    expect(read(text)).toMatch(error);
  });
});

describe("who a name is", () => {
  const me: DraftPlayer = { kind: "me", name: "Alex Reed" };
  const player = (name: string): DraftPlayer => ({ kind: "player", id: `id-${name}`, name });
  const people = [me, ...["Blake Stone", "Jordan", "Jordan Kay", "Chris Lane", "Chris Moor"].map(player)];
  const is = (written: string, sameName: OutsidePlayer[] = []) => whoIs(written, people, sameName);
  const lastPlayed = { at: "2025-03-04T01:00:00.000Z", event: "Tuesday Ladder" };
  const outside = (name: string, last: OutsidePlayer["lastPlayed"] = lastPlayed): OutsidePlayer => ({
    id: `id-${name}`,
    player: player(name),
    lastPlayed: last,
  });

  it("knows the Recorder: “me”, “I”, or their own name", () => {
    for (const written of ["me", "Me", "I", "alex", "Alex Reed"]) expect(is(written).player).toEqual(me);
  });

  it("takes a full name, or a first name only one Player has", () => {
    expect(is("blake  stone").player).toEqual(player("Blake Stone"));
    expect(is("Blake")).toEqual({ written: "Blake", player: player("Blake Stone"), unsure: false, guesses: [] });
    expect(is("jordan").player).toEqual(player("Jordan")); // exactly that name, though another starts with it
  });

  it("asks when a name fits several", () => {
    expect(is("Chris")).toEqual({ written: "Chris", player: null, unsure: true, guesses: [player("Chris Lane"), player("Chris Moor")] });
  });

  it("offers someone else in the Club with exactly this name, with their latest Match, but doesn't choose them", () => {
    expect(is("Quinn", [outside("Quinn")])).toEqual({
      written: "Quinn",
      player: null,
      unsure: true,
      guesses: [player("Quinn")],
      outside: { "id-Quinn": lastPlayed },
    });
    expect(is("Quinn", [outside("Quinn"), { ...outside("Quinn", null), id: "id-Quinn-2", player: { kind: "player", id: "id-Quinn-2", name: "Quinn" } }]).outside).toEqual({
      "id-Quinn": lastPlayed,
      "id-Quinn-2": null,
    });
  });

  it("offers them beside the Players here whose name starts with it", () => {
    expect(is("Blake", [outside("Blake")])).toMatchObject({
      player: null,
      unsure: true,
      guesses: [player("Blake"), player("Blake Stone")],
      outside: { "id-Blake": lastPlayed },
    });
  });

  it("takes a Player here with exactly the name, whoever else in the Club has it", () => {
    expect(is("Jordan", [outside("Jordan")])).toEqual({ written: "Jordan", player: player("Jordan"), unsure: false, guesses: [] });
  });

  it("leaves anyone else as a new name to confirm", () => {
    for (const written of ["Harper", "Bla", "Stone"]) {
      expect(is(written)).toEqual({ written, player: null, unsure: false, guesses: [] });
    }
  });
});
