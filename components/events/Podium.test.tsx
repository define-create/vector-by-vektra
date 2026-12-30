/**
 * Podium — tied players share a step; ranks below a tie move up. A Podium is for Players, not
 * Teams: partners who played every Match together are split by Rating (#118 follow-up).
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import React from "react";
import { render, screen } from "@testing-library/react";
import { Podium } from "./Podium";

jest.mock("@/lib/db", () => ({ prisma: {} }));
jest.mock("next/cache", () => ({ unstable_cache: (fn: unknown) => fn }));
import { rankPlayers, type EventPlayer, type MatchRow } from "@/lib/services/events";

function p(displayName: string, rank: number, tied: boolean, wins = 3, losses = 1): EventPlayer {
  return { id: displayName, displayName, rating: 1000, wins, losses, rank, tied };
}

/** The step whose medal label reads `medal` ("Gold", "Silver", "Bronze"). */
function step(medal: string): HTMLElement {
  return screen.getByText(medal).closest(".flex-1") as HTMLElement;
}

/** The step in column `index` (0 = Silver, 1 = Gold, 2 = Bronze), labelled or not. */
function column(index: number): HTMLElement {
  return document.querySelectorAll(".flex-1")[index] as HTMLElement;
}

describe("Podium", () => {
  it("shows every tied player on their step and moves the next player up to Bronze", () => {
    render(
      <Podium
        players={[
          p("Joel", 1, false, 4, 0),
          p("Paul", 2, true, 3, 1),
          p("Stone", 2, true, 3, 2),
          p("Travis", 2, true, 3, 1),
          p("Almir", 3, false, 2, 2),
        ]}
      />,
    );

    expect(step("Gold")).toHaveTextContent("Joel");
    for (const name of ["Paul", "Stone", "Travis"]) expect(step("Silver")).toHaveTextContent(name);
    expect(step("Bronze")).toHaveTextContent("Almir");
    expect(screen.getAllByText("Silver")).toHaveLength(1); // no second "Silver" step
  });

  it("shows each tied player's own record", () => {
    render(<Podium players={[p("Joel", 1, false, 4, 0), p("Paul", 2, true, 3, 1), p("Stone", 2, true, 3, 2)]} />);

    expect(step("Silver")).toHaveTextContent("3W – 1L");
    expect(step("Silver")).toHaveTextContent("3W – 2L");
  });

  it("shows three names and '+N more' when more than three players share a step", () => {
    render(
      <Podium
        players={[p("Joel", 1, false), ...["A", "B", "C", "D", "E"].map((n) => p(n, 2, true)), p("Zed", 3, false)]}
      />,
    );

    const silver = step("Silver");
    expect(silver).toHaveTextContent("A");
    expect(silver).toHaveTextContent("B");
    expect(silver).toHaveTextContent("C");
    expect(silver).not.toHaveTextContent("D");
    expect(silver).not.toHaveTextContent("E");
    expect(silver).toHaveTextContent("+2 more");
  });

  it("leaves Silver and Bronze blank when everyone is tied for Gold", () => {
    render(<Podium players={[p("A", 1, true), p("B", 1, true), p("C", 1, true)]} />);

    expect(step("Gold")).toHaveTextContent("A");
    expect(screen.queryByText("Silver")).not.toBeInTheDocument();
    expect(screen.queryByText("Bronze")).not.toBeInTheDocument();
    expect(column(0).textContent).toBe(""); // Silver column
    expect(column(2).textContent).toBe(""); // Bronze column
  });

  it("gives partners who played every Match together a step each, the higher Rating above", () => {
    // Every name is made up. Riley and Jo won both their Matches together; Lee and Sam partnered
    // too, beating Kit and Ash and losing to Riley and Jo.
    const together = (id: string, team1: string[], team2: string[], t1: number, t2: number): MatchRow => ({
      id,
      matchDate: new Date("2026-12-21T22:00:00Z"),
      participants: [
        ...team1.map((playerId) => ({ playerId, team: 1, player: { displayName: playerId } })),
        ...team2.map((playerId) => ({ playerId, team: 2, player: { displayName: playerId } })),
      ],
      games: [{ team1Score: t1, team2Score: t2 }],
    });
    const entry = (name: string, wins: number, losses: number, rating: number) => ({ id: name, displayName: name, rating, wins, losses });
    const players = rankPlayers(
      [entry("Riley", 2, 0, 1041), entry("Jo", 2, 0, 1087), entry("Lee", 1, 1, 990), entry("Sam", 1, 1, 1010)],
      [
        together("m1", ["Riley", "Jo"], ["Lee", "Sam"], 11, 7),
        together("m2", ["Riley", "Jo"], ["Kit", "Ash"], 11, 4),
        together("m3", ["Lee", "Sam"], ["Kit", "Ash"], 11, 9),
      ],
    );

    render(<Podium players={players} />);

    expect(step("Gold")).toHaveTextContent("Jo");
    expect(step("Gold")).not.toHaveTextContent("Riley");
    expect(step("Silver")).toHaveTextContent("Riley");
    expect(step("Bronze")).toHaveTextContent("Sam");
    expect(step("Bronze")).not.toHaveTextContent("Lee");
  });
});
