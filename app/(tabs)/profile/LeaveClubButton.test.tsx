/**
 * Leaving the open Club from Profile (#85): asked first, then the screen goes
 * Home and refreshes, so the switcher no longer lists the Club. The last
 * Admin is told why they can't. Every name is made up.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

const push = jest.fn();
const refresh = jest.fn();
jest.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh }) }));

import { LeaveClubButton } from "./LeaveClubButton";

const fetchMock = jest.fn();
beforeEach(() => {
  jest.clearAllMocks();
  global.fetch = fetchMock as unknown as typeof fetch;
});

const startLeaving = () => {
  render(<LeaveClubButton clubId="club-harbour" clubName="Harbour Lane" />);
  fireEvent.click(screen.getByRole("button", { name: "Leave Harbour Lane" }));
};

it("asks first, and leaves nothing on Cancel", () => {
  startLeaving();
  expect(screen.getByText(/Your Matches stay in its history/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect(fetchMock).not.toHaveBeenCalled();
  expect(screen.getByRole("button", { name: "Leave Harbour Lane" })).toBeInTheDocument();
});

it("leaves the Club, then goes Home and refreshes, so the switcher drops it", async () => {
  fetchMock.mockResolvedValue({ ok: true, json: async () => ({ ok: true }) });
  startLeaving();
  fireEvent.click(screen.getByRole("button", { name: "Leave" }));

  await waitFor(() => expect(refresh).toHaveBeenCalled());
  expect(fetchMock).toHaveBeenCalledWith(
    "/api/account/leave-club",
    expect.objectContaining({ method: "POST", body: JSON.stringify({ clubId: "club-harbour" }) }),
  );
  expect(push).toHaveBeenCalledWith("/command");
});

it("tells the last Admin why they can't leave, and stays put", async () => {
  const error = "You're this Club's only Admin. Make someone else an Admin before you leave.";
  fetchMock.mockResolvedValue({ ok: false, json: async () => ({ error }) });
  startLeaving();
  fireEvent.click(screen.getByRole("button", { name: "Leave" }));

  expect(await screen.findByRole("alert")).toHaveTextContent(error);
  expect(push).not.toHaveBeenCalled();
  expect(refresh).not.toHaveBeenCalled();
});
