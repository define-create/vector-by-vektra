/**
 * The top of every screen shows the open Club (#58), with a switcher when the
 * Account is in more than one (#78). Every name is made up.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import React from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";

const refresh = jest.fn();
jest.mock("next-auth/react", () => ({ useSession: () => ({ data: null }) }));
jest.mock("next/navigation", () => ({ useRouter: () => ({ refresh, push: jest.fn() }) }));

import TopHeader from "./TopHeader";

const FOUNDERS = { id: "founders-club", name: "Founders Club" };
const RIVERSIDE = { id: "club-riverside", name: "Riverside" };
const HARBOUR = { id: "club-harbour", name: "Harbour Lane" };

const fetchMock = jest.fn();
beforeEach(() => {
  jest.clearAllMocks();
  global.fetch = fetchMock as unknown as typeof fetch;
  fetchMock.mockResolvedValue({ ok: true, json: async () => ({ ok: true }) });
});

it("shows the Club's name", () => {
  render(<TopHeader clubName="Founders Club" />);
  expect(screen.getByText("Founders Club")).toBeInTheDocument();
});

it("shows no name when there's no Club to show", () => {
  render(<TopHeader clubName={null} />);
  expect(screen.queryByText("Founders Club")).not.toBeInTheDocument();
});

it("offers no switcher to someone who's only in one Club", () => {
  render(<TopHeader clubName="Founders Club" clubs={[FOUNDERS]} openClubId={FOUNDERS.id} />);
  expect(screen.getByText("Founders Club")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /Founders Club/ })).not.toBeInTheDocument();
});

it("lists the Account's Clubs and switches the open Club", async () => {
  render(<TopHeader clubName="Founders Club" clubs={[FOUNDERS, RIVERSIDE, HARBOUR]} openClubId={FOUNDERS.id} />);

  fireEvent.click(screen.getByRole("button", { name: /Founders Club/ }));
  const list = screen.getByRole("menu", { name: "Your Clubs" });
  expect(within(list).getAllByRole("menuitemradio").map((i) => i.textContent)).toEqual([
    "Founders Club",
    "Riverside",
    "Harbour Lane",
  ]);
  expect(within(list).getByRole("menuitemradio", { name: "Founders Club" })).toHaveAttribute("aria-checked", "true");

  fireEvent.click(within(list).getByRole("menuitemradio", { name: "Riverside" }));
  await waitFor(() => expect(refresh).toHaveBeenCalled());
  expect(fetchMock).toHaveBeenCalledWith(
    "/api/account/open-club",
    expect.objectContaining({ method: "POST", body: JSON.stringify({ clubId: "club-riverside" }) }),
  );
  expect(screen.queryByRole("menu")).not.toBeInTheDocument();
});

it("doesn't switch to the Club that's already open", () => {
  render(<TopHeader clubName="Founders Club" clubs={[FOUNDERS, RIVERSIDE]} openClubId={FOUNDERS.id} />);
  fireEvent.click(screen.getByRole("button", { name: /Founders Club/ }));
  fireEvent.click(screen.getByRole("menuitemradio", { name: "Founders Club" }));
  expect(fetchMock).not.toHaveBeenCalled();
});
