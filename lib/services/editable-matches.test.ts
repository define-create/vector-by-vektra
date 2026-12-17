import { toEditableMatch } from "./editable-matches";

const row = {
  id: "m1",
  createdAt: new Date("2026-03-31T18:16:00.000Z"), // 2:16 pm Mar 31 in New York
  tag: "Tuesday Ladder",
  participants: [
    { team: 2, player: { displayName: "Casey" } },
    { team: 1, player: { displayName: "Avery" } },
    { team: 2, player: { displayName: "Drew" } },
    { team: 1, player: { displayName: "Blake" } },
  ],
  games: [
    { gameOrder: 2, team1Score: 9, team2Score: 11 },
    { gameOrder: 1, team1Score: 11, team2Score: 1 },
  ],
};

describe("toEditableMatch", () => {
  it("gives the Teams, the score in game order, the Event and when it was recorded", () => {
    expect(toEditableMatch(row)).toEqual({
      id: "m1",
      recordedAt: "2026-03-31T18:16:00.000Z",
      expiresAt: "2026-04-01T04:00:00.000Z",
      team1: ["Avery", "Blake"],
      team2: ["Casey", "Drew"],
      score: "11–1, 9–11",
      event: "Tuesday Ladder",
    });
  });
});
