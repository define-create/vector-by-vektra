/**
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import React from "react";
import { render, screen } from "@testing-library/react";
import EditableMatchesList from "./EditableMatchesList";
import type { EditableMatch } from "@/lib/services/editable-matches";

const match = (id: string, recordedAt: string, over: Partial<EditableMatch> = {}): EditableMatch => ({
  id,
  recordedAt,
  expiresAt: "2026-04-01T04:00:00.000Z",
  team1: ["Avery", "Blake"],
  team2: ["Casey", "Drew"],
  score: "11–1",
  event: null,
  ...over,
});

// 3 pm Mar 31 in New York.
const NOW = new Date("2026-03-31T19:00:00.000Z");

describe("EditableMatchesList", () => {
  it("lists every Match that can still be fixed, each linking to its edit screen", () => {
    render(
      <EditableMatchesList
        now={NOW}
        matches={[
          match("m2", "2026-03-31T18:37:00.000Z", { team2: ["Emery", "Finn"], score: "9–11" }),
          match("m1", "2026-03-31T18:16:00.000Z"),
        ]}
      />,
    );

    const links = screen.getAllByRole("link");
    expect(links.map((a) => a.getAttribute("href"))).toEqual(["/enter/edit/m2", "/enter/edit/m1"]);
    expect(links[0]).toHaveTextContent("2:37 PM");
    expect(links[0]).toHaveTextContent("Avery & Blake");
    expect(links[0]).toHaveTextContent("9–11");
    expect(links[0]).toHaveTextContent("Emery & Finn");
    expect(links[1]).toHaveTextContent("2:16 PM");
    expect(links[1]).toHaveTextContent("11–1");
  });

  it("shows one Match too", () => {
    render(<EditableMatchesList now={NOW} matches={[match("m1", "2026-03-31T18:16:00.000Z")]} />);

    expect(screen.getAllByRole("link")).toHaveLength(1);
  });

  it("shows nothing when there's no Match left to fix", () => {
    const { container } = render(<EditableMatchesList now={NOW} matches={[]} />);

    expect(container).toBeEmptyDOMElement();
  });

  it("leaves out Matches whose window has closed", () => {
    render(
      <EditableMatchesList
        now={new Date("2026-04-01T04:01:00.000Z")}
        matches={[match("m1", "2026-03-31T18:16:00.000Z")]}
      />,
    );

    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });
});
