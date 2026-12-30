/**
 * A new Account is asked for its Nickname once (#56), in the signed-out
 * layout (#128). Every name is made up.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

const push = jest.fn();
jest.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh: jest.fn() }) }));

const update = jest.fn();
jest.mock("next-auth/react", () => ({ useSession: () => ({ data: null, update }) }));

import WelcomeForm from "./WelcomeForm";

const WelcomePage = () => <WelcomeForm initialName="jordan.lee" />;

const fetchMock = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  global.fetch = fetchMock as unknown as typeof fetch;
  fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({ ok: true }) });
  update.mockResolvedValue({});
});

const inOrder = (els: HTMLElement[]) => {
  for (let i = 1; i < els.length; i++) {
    expect(els[i - 1].compareDocumentPosition(els[i]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  }
};

it("shows the wordmark, the title and its line, Nickname and Continue, in that order, with no Back", () => {
  render(<WelcomePage />);
  inOrder([
    screen.getByText("Vector"),
    screen.getByRole("heading", { level: 1, name: "Pick a nickname" }),
    screen.getByText("Other Players see it on Matches and Leaderboards."),
    screen.getByRole("textbox", { name: "Nickname" }),
    screen.getByRole("button", { name: "Continue" }),
  ]);
  expect(screen.queryByRole("link", { name: "Back" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Back" })).toBeNull();
});

it("asks for a Nickname, starting from the one made from the email", () => {
  render(<WelcomePage />);
  expect(screen.getByRole("textbox", { name: "Nickname" })).toHaveValue("jordan.lee");
});

it("saves the name, stops asking, and goes Home", async () => {
  render(<WelcomePage />);
  fireEvent.change(screen.getByRole("textbox", { name: "Nickname" }), { target: { value: "Jordan Lee" } });
  fireEvent.click(screen.getByRole("button", { name: "Continue" }));

  await waitFor(() =>
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/account/name",
      expect.objectContaining({ method: "PATCH", body: JSON.stringify({ name: "Jordan Lee" }) }),
    ),
  );
  await waitFor(() => expect(update).toHaveBeenCalledWith({ nameGiven: true }));
  await waitFor(() => expect(push).toHaveBeenCalledWith("/command"));
});

it("says why a name was refused, and stays", async () => {
  fetchMock.mockResolvedValue({ ok: false, status: 400, json: async () => ({ error: "Enter your name, up to 50 characters." }) });
  render(<WelcomePage />);
  fireEvent.click(screen.getByRole("button", { name: "Continue" }));

  expect(await screen.findByText("Enter your name, up to 50 characters.")).toBeInTheDocument();
  expect(update).not.toHaveBeenCalled();
  expect(push).not.toHaveBeenCalled();
});
