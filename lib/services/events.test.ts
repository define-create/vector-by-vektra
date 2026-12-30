jest.mock("@/lib/db", () => ({ prisma: {} }));
jest.mock("next/cache", () => ({ unstable_cache: (fn: unknown) => fn }));

import { rankPlayers, type MatchRow, type PlayerEntry } from "./events";

function player(name: string, wins: number, losses = 0, rating = 1000): PlayerEntry {
  return { id: name, displayName: name, rating, wins, losses };
}

let matchSeq = 0;
/** A match between two teams of player ids, with a single game. */
function match(team1: string[], team2: string[], team1Score: number, team2Score: number): MatchRow {
  return {
    id: `m${++matchSeq}`,
    matchDate: new Date("2026-10-11T22:00:00Z"),
    participants: [
      ...team1.map((id) => ({ playerId: id, team: 1, player: { displayName: id } })),
      ...team2.map((id) => ({ playerId: id, team: 2, player: { displayName: id } })),
    ],
    games: [{ team1Score, team2Score }],
  };
}

const places = (ranked: ReturnType<typeof rankPlayers>) =>
  ranked.map((p) => [p.displayName, p.rank, p.tied]);

describe("rankPlayers", () => {
  it("numbers places densely after a three-way tie head-to-head can't break", () => {
    const ranked = rankPlayers(
      [player("Almir", 2), player("Paul", 3, 1), player("Joel", 4), player("Stone", 3, 2), player("Travis", 3)],
      [], // no head-to-head between the tied players
    );

    expect(places(ranked)).toEqual([
      ["Joel", 1, false],
      ["Paul", 2, true],
      ["Stone", 2, true],
      ["Travis", 2, true],
      ["Almir", 3, false],
    ]);
  });

  it("keeps places dense when the head-to-head tiebreak splits a group", () => {
    // Ann, Ben, Cal and Dan all have 3 wins. Ann beat Ben, then beat Cal and Dan,
    // both 11–5, so Ann is ahead and the other three stay tied (0 H2H wins, −6 each).
    const matches = [match(["Ann", "X1"], ["Ben", "X2"], 11, 5), match(["Ann", "X1"], ["Cal", "Dan"], 11, 5)];
    const ranked = rankPlayers(
      [player("Zed", 5), player("Ann", 3), player("Ben", 3), player("Cal", 3), player("Dan", 3), player("Eve", 1)],
      matches,
    );

    expect(places(ranked)).toEqual([
      ["Zed", 1, false],
      ["Ann", 2, false],
      ["Ben", 3, true],
      ["Cal", 3, true],
      ["Dan", 3, true],
      ["Eve", 4, false],
    ]);
  });

  it("separates players with the same record by head-to-head instead of sharing a place", () => {
    // Decision 2026-10-11: same record is not a tie when head-to-head separates
    // the players (as at that day's event). Ann beat Ben and Cal (2 H2H wins).
    // Ben and Cal split their games 1–1 (1 H2H win each), but Ben is ahead on
    // head-to-head points: −2 + 2 − 2 = −2 against Cal's −6 − 2 + 2 = −6.
    const matches = [
      match(["Ann", "X1"], ["Ben", "X2"], 11, 9),
      match(["Ann", "X3"], ["Cal", "X4"], 11, 5),
      match(["Ben", "X5"], ["Cal", "X6"], 11, 9),
      match(["Cal", "X7"], ["Ben", "X8"], 11, 9),
    ];
    const ranked = rankPlayers(
      [player("Joel", 5, 1), player("Ann", 4, 2), player("Ben", 4, 2), player("Cal", 4, 2), player("Eve", 3, 3)],
      matches,
    );

    expect(places(ranked)).toEqual([
      ["Joel", 1, false],
      ["Ann", 2, false],
      ["Ben", 3, false],
      ["Cal", 4, false],
      ["Eve", 5, false],
    ]);
  });

  it("puts everyone in first place when everyone is tied", () => {
    const ranked = rankPlayers([player("A", 2), player("B", 2), player("C", 2)], []);

    expect(ranked.map((p) => p.rank)).toEqual([1, 1, 1]);
    expect(ranked.every((p) => p.tied)).toBe(true);
  });

  it("numbers 1, 2, 3 with no ties flagged when nobody is tied", () => {
    const ranked = rankPlayers([player("C", 1), player("A", 3), player("B", 2)], []);

    expect(places(ranked)).toEqual([
      ["A", 1, false],
      ["B", 2, false],
      ["C", 3, false],
    ]);
  });

  describe("a Podium is for Players, not Teams: Rating breaks what's left", () => {
    it("puts the higher Rating ahead when partners played every Match together", () => {
      // Riley and Jo partnered all day: same wins, never opponents, so Head-to-Head can't split them.
      const matches = [match(["Riley", "Jo"], ["Lee", "Sam"], 11, 7), match(["Riley", "Jo"], ["Kit", "Ash"], 11, 4)];
      const ranked = rankPlayers(
        [player("Riley", 2, 0, 1041), player("Jo", 2, 0, 1087), player("Lee", 1, 1, 990), player("Sam", 1, 1, 1010)],
        matches,
      );

      expect(places(ranked)).toEqual([
        ["Jo", 1, false],
        ["Riley", 2, false],
        ["Sam", 3, false],
        ["Lee", 4, false],
      ]);
    });

    it("uses Rating only after wins and Head-to-Head", () => {
      // Ann beat Ben head to head, so Ann is ahead despite the lower Rating; Zed has more wins than both.
      const matches = [match(["Ann", "X1"], ["Ben", "X2"], 11, 9)];
      const ranked = rankPlayers([player("Ann", 3, 1, 950), player("Ben", 3, 1, 1200), player("Zed", 4, 0, 900)], matches);

      expect(places(ranked)).toEqual([
        ["Zed", 1, false],
        ["Ann", 2, false],
        ["Ben", 3, false],
      ]);
    });

    it("uses Rating only after Head-to-Head points too", () => {
      // Ben and Cal split their games 1–1, but Ben is ahead on Head-to-Head points (+6 against −6),
      // so Ben stays ahead of Cal's higher Rating.
      const matches = [match(["Ben", "X1"], ["Cal", "X2"], 11, 3), match(["Cal", "X3"], ["Ben", "X4"], 11, 9)];
      const ranked = rankPlayers([player("Ben", 3, 1, 950), player("Cal", 3, 1, 1200)], matches);

      expect(places(ranked)).toEqual([
        ["Ben", 1, false],
        ["Cal", 2, false],
      ]);
    });

    it("still shares a place when the Ratings shown are the same", () => {
      // 1083.2 and 1082.6 both show as 1083.
      const ranked = rankPlayers([player("Riley", 2, 0, 1083.2), player("Jo", 2, 0, 1082.6), player("Lee", 1, 1, 1100)], []);

      expect(places(ranked)).toEqual([
        ["Riley", 1, true],
        ["Jo", 1, true],
        ["Lee", 2, false],
      ]);
    });
  });

  it("returns an empty list for no players", () => {
    expect(rankPlayers([], [])).toEqual([]);
  });
});
