/**
 * "Send feedback" on Profile (#114) opens the Feedback sheet. A Guest has no email to be
 * replied to, so it asks for one first (#103). Every name is made up.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import React from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";

const refresh = jest.fn();
const mockUpdate = jest.fn();
type MockSession = { user: { name: string; role: string; guest?: boolean; email?: string | null } };
let mockSession: MockSession | null = null;
const mockSignIn = jest.fn();
jest.mock("next-auth/react", () => ({
  useSession: () => ({ data: mockSession, update: mockUpdate }),
  signIn: (...args: unknown[]) => mockSignIn(...args),
}));
jest.mock("next/navigation", () => ({ useRouter: () => ({ refresh, push: jest.fn() }) }));

import { List } from "@/components/List";
import { SendFeedback } from "./SendFeedback";

const fetchMock = jest.fn();
beforeEach(() => {
  jest.clearAllMocks();
  mockSession = null;
  global.fetch = fetchMock as unknown as typeof fetch;
  fetchMock.mockResolvedValue({ ok: true, json: async () => ({ ok: true }) });
});

const showRow = () =>
  render(
    <List>
      <SendFeedback />
    </List>,
  );

it("is a row on Profile that opens something", () => {
  mockSession = { user: { name: "Sam", role: "user", guest: false, email: "sam@example.com" } };
  showRow();
  const row = screen.getByRole("button", { name: "Send feedback" });
  expect(row.closest("li")).not.toBeNull();
  expect(row.querySelector("svg")).not.toBeNull();
});

describe("Feedback for a Guest (#103)", () => {
  const guest = (): MockSession => ({ user: { name: "Sam", role: "user", guest: true, email: null } });

  it("opens \"Add your email to send Feedback\" with the email form, not nothing", () => {
    mockSession = guest();
    showRow();

    fireEvent.click(screen.getByRole("button", { name: "Send feedback" }));

    const sheet = screen.getByRole("dialog", { name: "Add your email to send Feedback" });
    expect(within(sheet).getByRole("textbox", { name: "Email" })).toBeInTheDocument();
    expect(within(sheet).getByRole("button", { name: "Email me a code" })).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Send Feedback" })).not.toBeInTheDocument();
  });

  it("opens Feedback once the email is added", async () => {
    mockSession = guest();
    fetchMock.mockImplementation(async (url: string) =>
      url === "/api/account/email/code"
        ? { ok: true, status: 200, json: async () => ({ ok: true }) }
        : { ok: true, status: 200, json: async () => ({ message: "Your email is added.", signInToken: "t" }) },
    );
    mockSignIn.mockImplementation(async () => {
      mockSession = { user: { name: "Sam", role: "user", guest: false, email: "sam@example.com" } };
      return { ok: true, error: undefined };
    });
    showRow();

    fireEvent.click(screen.getByRole("button", { name: "Send feedback" }));
    const sheet = screen.getByRole("dialog", { name: "Add your email to send Feedback" });
    fireEvent.change(within(sheet).getByRole("textbox", { name: "Email" }), { target: { value: "sam@example.com" } });
    fireEvent.click(within(sheet).getByRole("button", { name: "Email me a code" }));
    fireEvent.change(await within(sheet).findByRole("textbox", { name: "Digit 1" }), { target: { value: "123456" } });
    fireEvent.click(await screen.findByRole("button", { name: "Done" }));

    const feedback = await screen.findByRole("dialog", { name: "Send Feedback" });
    expect(feedback).toHaveTextContent("We'll reply to: sam@example.com");
    expect(screen.queryByRole("dialog", { name: "Add your email to send Feedback" })).not.toBeInTheDocument();
  });

  it("doesn't open Feedback when the sign-in with the new email didn't work", async () => {
    mockSession = guest();
    fetchMock.mockImplementation(async (url: string) =>
      url === "/api/account/email/code"
        ? { ok: true, status: 200, json: async () => ({ ok: true }) }
        : { ok: true, status: 200, json: async () => ({ message: "Your email is added.", signInToken: "t" }) },
    );
    mockSignIn.mockResolvedValue({ ok: false, error: "CredentialsSignin" });
    showRow();

    fireEvent.click(screen.getByRole("button", { name: "Send feedback" }));
    const sheet = screen.getByRole("dialog", { name: "Add your email to send Feedback" });
    fireEvent.change(within(sheet).getByRole("textbox", { name: "Email" }), { target: { value: "sam@example.com" } });
    fireEvent.click(within(sheet).getByRole("button", { name: "Email me a code" }));
    fireEvent.change(await within(sheet).findByRole("textbox", { name: "Digit 1" }), { target: { value: "123456" } });
    expect(await within(sheet).findByText(/Sign in with your email to carry on/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Done" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("opens Feedback straight away for an Account with an email, as before", () => {
    mockSession = { user: { name: "Sam", role: "user", guest: false, email: "sam@example.com" } };
    showRow();

    fireEvent.click(screen.getByRole("button", { name: "Send feedback" }));

    expect(screen.queryByRole("dialog", { name: /add your email/i })).not.toBeInTheDocument();
    const feedback = screen.getByRole("dialog", { name: "Send Feedback" });
    expect(feedback).toHaveTextContent("sam@example.com");
  });
});
