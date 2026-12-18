/**
 * Admin Tags page: the rename form comes before the list of Tags, and a Tag's
 * "Rename" goes to it. Every name is made up.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import { fireEvent, render, screen } from "@testing-library/react";
import AdminTagsPage from "./page";

beforeEach(() => {
  global.fetch = jest.fn().mockResolvedValue({
    ok: true,
    json: () => Promise.resolve({ tags: [{ tag: "Sat Social", count: 4 }, { tag: "Tuesday Ladder", count: 2 }] }),
  }) as jest.Mock;
});

it("shows the rename form above the list", async () => {
  render(<AdminTagsPage />);
  const row = await screen.findByRole("cell", { name: "Sat Social" });
  const form = screen.getByRole("heading", { name: "Rename / Merge" });

  expect(form.compareDocumentPosition(row) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});

it("fills From and goes to To when a Tag's Rename is tapped", async () => {
  render(<AdminTagsPage />);
  await screen.findByRole("cell", { name: "Tuesday Ladder" });
  fireEvent.click(screen.getAllByRole("button", { name: "Rename →" })[1]!);

  expect(screen.getByLabelText("From")).toHaveValue("Tuesday Ladder");
  expect(screen.getByLabelText("To")).toHaveFocus();
});
