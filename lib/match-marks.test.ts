/**
 * The marks on a Player's Match rows (#140): Edit until midnight on a Match they recorded today,
 * Disputed while a Dispute is open, one mark at most, and marked older Matches on top of Recent
 * Matches. Every name is made up.
 */

import { markedOnTop, matchMarks } from "./match-marks";
import type { LastMatch } from "@/lib/services/command";

const NOW = new Date("2026-12-30T20:00:00Z");
const MIDNIGHT = "2026-12-31T05:00:00.000Z";

function row(id: string, matchDate: string): LastMatch {
  return {
    id,
    matchDate,
    outcome: "win",
    partnerName: "Jo Park",
    partnerId: "p-jo",
    opponentNames: ["Lee Ortiz", "Kit Moss"],
    opponentIds: ["p-lee", "p-kit"],
    score: "11–7",
    tag: null,
    ratingDelta: 4,
  };
}

describe("matchMarks", () => {
  it("marks a Match recorded today Edit until its window closes at midnight", () => {
    const editable = [{ id: "m1", expiresAt: MIDNIGHT }];
    expect(matchMarks({ editable, disputedIds: [], now: NOW }).get("m1")).toBe("edit");
    expect(matchMarks({ editable, disputedIds: [], now: new Date(MIDNIGHT) }).has("m1")).toBe(false);
  });

  it("marks a Match with an open Dispute Disputed, and Disputed wins when both apply", () => {
    const marks = matchMarks({ editable: [{ id: "m1", expiresAt: MIDNIGHT }], disputedIds: ["m1", "m2"], now: NOW });
    expect(marks.get("m1")).toBe("disputed");
    expect(marks.get("m2")).toBe("disputed");
    expect(marks.has("m3")).toBe(false);
  });
});

describe("markedOnTop", () => {
  // Newest first: six Matches this month, then one played Dec 3.
  const rows = [
    row("n1", "2026-12-30T18:00:00Z"),
    row("n2", "2026-12-30T17:00:00Z"),
    row("n3", "2026-12-20T17:00:00Z"),
    row("n4", "2026-12-19T17:00:00Z"),
    row("n5", "2026-12-19T16:00:00Z"),
    row("n6", "2026-12-12T16:00:00Z"),
    row("dec3", "2026-12-03T16:00:00Z"),
  ];

  it("shows the 5 newest when no older Match has a mark", () => {
    expect(markedOnTop(rows, new Map([["n2", "edit"]]), 5).map((m) => m.id)).toEqual(["n1", "n2", "n3", "n4", "n5"]);
  });

  it("puts a marked Match older than the 5 newest on top of them, newest first", () => {
    const marks = new Map([
      ["dec3", "edit"],
      ["n6", "disputed"],
    ] as const);
    expect(markedOnTop(rows, marks, 5).map((m) => m.id)).toEqual(["n6", "dec3", "n1", "n2", "n3", "n4", "n5"]);
  });
});
