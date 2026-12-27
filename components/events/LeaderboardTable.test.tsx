/**
 * LeaderboardTable — tied ranks are shown as "T2".
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import React from "react";
import { render, screen } from "@testing-library/react";
import { LeaderboardTable } from "./LeaderboardTable";
import { type EventPlayer } from "@/lib/services/events";

function p(displayName: string, rank: number, tied: boolean): EventPlayer {
  return { id: displayName, displayName, rating: 1000, wins: 3, losses: 1, rank, tied };
}

describe("LeaderboardTable", () => {
  it("prefixes tied ranks with T", () => {
    render(
      <LeaderboardTable
        players={[p("Joel", 1, false), p("Paul", 2, true), p("Stone", 2, true), p("Travis", 2, true), p("Almir", 3, false)]}
      />,
    );

    const rankOf = (name: string) => screen.getByText(name).closest("div")?.firstElementChild?.textContent;
    expect(["Joel", "Paul", "Stone", "Travis", "Almir"].map(rankOf)).toEqual(["1", "T2", "T2", "T2", "3"]);
  });
});
