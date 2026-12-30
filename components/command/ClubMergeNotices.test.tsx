/**
 * The notice for a merged Club's Members on Home (#86): shown, noted as seen
 * at once so it isn't shown again, and put away with its close button (#120). Every name is made up.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { ClubMergeNotices } from "./ClubMergeNotices";

const fetchMock = jest.fn(async () => ({ ok: true, json: async () => ({ ok: true }) }));

beforeEach(() => {
  jest.clearAllMocks();
  global.fetch = fetchMock as unknown as typeof fetch;
});

it("tells a Member their Club is now part of another, once", async () => {
  render(<ClubMergeNotices notices={[{ fromName: "Pier Smashers", intoName: "Harbour Lane" }]} />);

  expect(screen.getByRole("status")).toHaveTextContent("Pier Smashers is now part of Harbour Lane");
  expect(screen.getByRole("status")).toHaveTextContent("Its Matches, Members and Events are all here.");
  await waitFor(() => expect(fetchMock).toHaveBeenCalledWith("/api/account/club-merge-notices", { method: "POST" }));

  fireEvent.click(screen.getByRole("button", { name: "Close" }));
  expect(screen.queryByRole("status")).not.toBeInTheDocument();
});

it("puts each merge away by itself when there are two", () => {
  render(
    <ClubMergeNotices
      notices={[
        { fromName: "Pier Smashers", intoName: "Harbour Lane" },
        { fromName: "Dune Dinks", intoName: "Harbour Lane" },
      ]}
    />,
  );

  fireEvent.click(screen.getAllByRole("button", { name: "Close" })[0]!);
  expect(screen.getAllByRole("status")).toHaveLength(1);
  expect(screen.getByRole("status")).toHaveTextContent("Dune Dinks is now part of Harbour Lane");
});
