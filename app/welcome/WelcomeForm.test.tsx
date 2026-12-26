/**
 * A new Account is asked for its name once (#56). Every name is made up.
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

it("asks for a name, starting from the one made from the email", () => {
  render(<WelcomePage />);
  expect(screen.getByRole("heading", { name: "What's your nickname (visible to others)?" })).toBeInTheDocument();
  expect(screen.getByLabelText("Your nickname")).toHaveValue("jordan.lee");
});

it("saves the name, stops asking, and goes Home", async () => {
  render(<WelcomePage />);
  fireEvent.change(screen.getByLabelText("Your nickname"), { target: { value: "Jordan Lee" } });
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
