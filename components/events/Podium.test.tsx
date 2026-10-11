/**
 * Podium — tied players share a step; ranks below a tie move up.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import React from "react";
import { render, screen } from "@testing-library/react";
import { Podium } from "./Podium";
import { type EventPlayer } from "@/lib/services/events";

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
});
