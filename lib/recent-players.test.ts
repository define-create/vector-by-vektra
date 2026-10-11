import { orderRecentPlayers, type RecentMatch } from "./recent-players";

const ME = "me";

let participantSeq = 0;
/** A match given as [team 1 player ids, team 2 player ids], newest matches first in each test. */
function match(team1: string[], team2: string[]): RecentMatch {
  const participant = (playerId: string, team: number) => ({
    id: `p${String(++participantSeq).padStart(4, "0")}`,
    team,
    player: { id: playerId, displayName: playerId, rating: 1000, claimed: true, matchCount: 10 },
  });
  return { participants: [...team1.map((id) => participant(id, 1)), ...team2.map((id) => participant(id, 2))] };
}

const names = (matches: RecentMatch[], limit?: number) =>
  orderRecentPlayers(matches, ME, limit).map((p) => p.displayName);

describe("orderRecentPlayers", () => {
  it("puts an opponent from today's match before a partner from three weeks ago", () => {
    const today = match([ME, "Paul"], ["Stone", "Travis"]);
    const threeWeeksAgo = match([ME, "Old Partner"], ["X", "Y"]);

    expect(names([today, threeWeeksAgo])).toEqual(["Paul", "Stone", "Travis", "Old Partner", "X", "Y"]);
  });

  it("lists your partner before the opponents, even when you were on Team 2", () => {
    expect(names([match(["Stone", "Travis"], ["Paul", ME])])).toEqual(["Paul", "Stone", "Travis"]);
  });

  it("lists a player once, at their most recent position", () => {
    const latest = match([ME, "Joel"], ["Paul", "Stone"]);
    const earlier = match([ME, "Paul"], ["Joel", "Travis"]);

    expect(names([latest, earlier])).toEqual(["Joel", "Paul", "Stone", "Travis"]);
  });

  it("stops at 10 players", () => {
    const matches = [0, 1, 2, 3, 4].map((i) => match([ME, `A${i}`], [`B${i}`, `C${i}`]));

    const result = names(matches);
    expect(result).toHaveLength(10);
    expect(result.slice(-1)).toEqual(["A3"]);
  });

  it("never includes your own player", () => {
    expect(names([match([ME, "Paul"], ["Stone", "Travis"])])).not.toContain(ME);
  });

  it("lists Team 1 then Team 2 for a match you entered for others", () => {
    const enteredForOthers = match(["Joel", "Paul"], ["Stone", "Travis"]);
    const played = match([ME, "Almir"], ["X", "Y"]);

    expect(names([enteredForOthers, played])).toEqual(["Joel", "Paul", "Stone", "Travis", "Almir", "X", "Y"]);
  });

  it("orders players on the same team by participant id, not by input order", () => {
    const m = match([ME, "Paul"], ["Stone", "Travis"]);
    m.participants.reverse(); // the database returns participants in no fixed order

    expect(names([m])).toEqual(["Paul", "Stone", "Travis"]);
  });

  it("returns nothing for no matches", () => {
    expect(names([])).toEqual([]);
  });
});
