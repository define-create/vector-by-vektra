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
import { expectInOrder, expectNoBack } from "@/lib/testing/page-order";

const WelcomePage = () => <WelcomeForm initialName="jordan.lee" />;

const fetchMock = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  global.fetch = fetchMock as unknown as typeof fetch;
  fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({ ok: true }) });
  update.mockResolvedValue({});
});

it("shows the wordmark, the title and its line, Nickname and Continue, in that order, with no Back", () => {
  render(<WelcomePage />);
  expectInOrder([
    screen.getByText("Vector"),
    screen.getByRole("heading", { level: 1, name: "Pick a nickname" }),
    screen.getByText("Other Players see it on Matches and Leaderboards."),
    screen.getByRole("textbox", { name: "Nickname" }),
    screen.getByRole("button", { name: "Continue" }),
  ]);
  expectNoBack();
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

it("says on the field why a Nickname was refused, and stays", async () => {
  fetchMock.mockResolvedValue({ ok: false, status: 400, json: async () => ({ error: "Enter a nickname, up to 50 characters." }) });
  render(<WelcomePage />);
  fireEvent.click(screen.getByRole("button", { name: "Continue" }));

  await waitFor(() =>
    expect(screen.getByRole("textbox", { name: "Nickname" })).toHaveAccessibleDescription("Enter a nickname, up to 50 characters."),
  );
  expect(screen.queryByRole("alert", { name: /Couldn't save/ })).toBeNull();
  expect(update).not.toHaveBeenCalled();
  expect(push).not.toHaveBeenCalled();
});

it("says in a notice when saving failed for another reason, leaving the field alone", async () => {
  fetchMock.mockRejectedValue(new Error("offline"));
  render(<WelcomePage />);
  fireEvent.click(screen.getByRole("button", { name: "Continue" }));

  const notice = await screen.findByRole("alert");
  expect(notice).toHaveTextContent("Couldn't save your Nickname");
  expect(notice).toHaveTextContent("Something went wrong. Please try again.");
  expect(screen.getByRole("textbox", { name: "Nickname" })).not.toHaveAttribute("aria-invalid", "true");
  expect(push).not.toHaveBeenCalled();
});
