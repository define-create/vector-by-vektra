/**
 * An Account whose email was never verified (from before codes) verifies it
 * with an emailed code on the setup screen (#56), not a verification email.
 * Every email is made up.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

const refresh = jest.fn();
jest.mock("next/navigation", () => ({ useRouter: () => ({ push: jest.fn(), refresh }) }));

const signIn = jest.fn();
jest.mock("next-auth/react", () => ({ signIn: (...args: unknown[]) => signIn(...args) }));
jest.mock("@/components/players/InviteButton", () => () => null);

import { ClaimProfilePrompt } from "./ClaimProfilePrompt";

const fetchMock = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  global.fetch = fetchMock as unknown as typeof fetch;
  fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({ message: "Check your email." }) });
  signIn.mockResolvedValue({ ok: true, error: null });
});

it("verifies the email with a code sent to it, then shows the setup", async () => {
  render(<ClaimProfilePrompt emailVerified={false} userDisplayName="riley" userEmail="riley@example.com" />);
  expect(screen.queryByText(/resend/i)).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "Email me a code" }));
  await waitFor(() =>
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/auth/email-code",
      expect.objectContaining({ body: JSON.stringify({ email: "riley@example.com" }) }),
    ),
  );
  fireEvent.change((await screen.findAllByRole("textbox", { name: /digit/i }))[0], { target: { value: "482913" } });

  await waitFor(() =>
    expect(signIn).toHaveBeenCalledWith("email-code", { email: "riley@example.com", code: "482913", redirect: false }),
  );
  await waitFor(() => expect(refresh).toHaveBeenCalled());
});
