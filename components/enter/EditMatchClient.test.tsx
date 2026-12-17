/**
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import React from "react";
import { render, screen } from "@testing-library/react";
import EditMatchClient from "./EditMatchClient";

jest.mock("next/navigation", () => ({ useRouter: () => ({ push: jest.fn() }) }));

describe("EditMatchClient", () => {
  it("shows the Game Scores heading once", () => {
    render(
      <EditMatchClient
        matchId="m1"
        expiresAt="2099-01-01T05:00:00.000Z"
        team1={["Avery", "Blake"]}
        team2={["Casey", "Drew"]}
        initialGames={[{ gameOrder: 1, team1Score: 11, team2Score: 1 }]}
        initialTag=""
      />,
    );

    expect(screen.getAllByText(/^game scores$/i)).toHaveLength(1);
  });
});
