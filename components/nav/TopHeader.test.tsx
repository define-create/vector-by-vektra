/**
 * The top of every screen shows the open Club (#58), with a switcher when the
 * Account is in more than one (#78), and starting another Club there (#83).
 * Every name is made up.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import React from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";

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

import TopHeader from "./TopHeader";

const FOUNDERS = { id: "founders-club", name: "Founders Club" };
const RIVERSIDE = { id: "club-riverside", name: "Riverside" };
const HARBOUR = { id: "club-harbour", name: "Harbour Lane" };

const fetchMock = jest.fn();
beforeEach(() => {
  jest.clearAllMocks();
  mockSession = null;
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

it("offers someone in only one Club nothing to switch to, only to start another (#83)", () => {
  render(<TopHeader clubName="Founders Club" clubs={[FOUNDERS]} openClubId={FOUNDERS.id} />);
  fireEvent.click(screen.getByRole("button", { name: /Founders Club/ }));
  const list = screen.getByRole("menu", { name: "Your Clubs" });
  expect(within(list).getAllByRole("menuitemradio").map((i) => i.textContent)).toEqual(["Founders Club"]);
  expect(within(list).getByRole("menuitem", { name: "Start another Club" })).toBeInTheDocument();
});

it("says when the open Club is closed (#85)", () => {
  render(<TopHeader clubName="Harbour Lane" clubs={[HARBOUR]} openClubId={HARBOUR.id} closed />);
  expect(screen.getByRole("status")).toHaveTextContent(
    "Harbour Lane is closed. Its history stays, but nothing new can be recorded.",
  );
});

it("says nothing about closing while the Club is open", () => {
  render(<TopHeader clubName="Harbour Lane" clubs={[HARBOUR]} openClubId={HARBOUR.id} />);
  expect(screen.queryByText(/is closed/)).not.toBeInTheDocument();
});

it("offers nothing to an Account in no Club: its first Match starts one (#83)", () => {
  render(<TopHeader clubName="" clubs={[]} openClubId="no-club" />);
  expect(screen.queryByRole("button", { name: /Club/ })).not.toBeInTheDocument();
});

describe("starting another Club (#83)", () => {
  beforeEach(() => {
    mockSession = { user: { name: "Sam Rivera", role: "user" } };
  });
  const startAnother = (clubs = [FOUNDERS]) => {
    render(<TopHeader clubName="Founders Club" clubs={clubs} openClubId={FOUNDERS.id} />);
    fireEvent.click(screen.getByRole("button", { name: /Founders Club/ }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Start another Club" }));
  };

  it("has one field, the name, prefilled with the next of the Account's Clubs", () => {
    startAnother();
    expect(screen.getByLabelText("Club name")).toHaveValue("Sam Rivera's games 2");
    expect(screen.getAllByRole("textbox")).toHaveLength(1);
  });

  it("isn't offered to a Guest, who starts a Club only by recording a first Match", () => {
    mockSession = { user: { name: "Sam Rivera", role: "user", guest: true } };
    render(<TopHeader clubName="Founders Club" clubs={[FOUNDERS, RIVERSIDE]} openClubId={FOUNDERS.id} />);
    fireEvent.click(screen.getByRole("button", { name: /Founders Club/ }));
    expect(screen.queryByRole("menuitem", { name: "Start another Club" })).not.toBeInTheDocument();
  });

  it("counts the Clubs already there", () => {
    startAnother([FOUNDERS, RIVERSIDE]);
    expect(screen.getByLabelText("Club name")).toHaveValue("Sam Rivera's games 3");
  });

  it("starts it in the phone's time zone, then opens it", async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ club: { id: "club-new", name: "Sam's Tuesdays" } }) });
    startAnother();
    fireEvent.change(screen.getByLabelText("Club name"), { target: { value: "Sam's Tuesdays" } });
    fireEvent.click(screen.getByRole("button", { name: "Start" }));

    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/clubs",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ name: "Sam's Tuesdays", timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone }),
      }),
    );
    // The Admin link follows the Club just opened.
    expect(mockUpdate).toHaveBeenCalledWith({ clubSwitched: true });
    expect(screen.queryByLabelText("Club name")).not.toBeInTheDocument();
  });

  it("says why when it can't, and starts nothing", async () => {
    const message = "A Guest can start 1 Club. Add your email to start more.";
    fetchMock.mockResolvedValue({ ok: false, status: 403, json: async () => ({ error: "club_limit", message }) });
    startAnother();
    fireEvent.click(screen.getByRole("button", { name: "Start" }));

    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(refresh).not.toHaveBeenCalled();
  });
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

describe("Feedback for a Guest (#103)", () => {
  const guest = (): MockSession => ({ user: { name: "Sam", role: "user", guest: true, email: null } });

  it("opens \"Add your email to send Feedback\" with the email form, not nothing", () => {
    mockSession = guest();
    render(<TopHeader clubName="Founders Club" />);

    fireEvent.click(screen.getByRole("button", { name: "Send feedback" }));

    const sheet = screen.getByRole("dialog", { name: "Add your email to send Feedback" });
    expect(within(sheet).getByRole("textbox", { name: "Email" })).toBeInTheDocument();
    expect(within(sheet).getByRole("button", { name: "Email me a code" })).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Send feedback" })).not.toBeInTheDocument();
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
    render(<TopHeader clubName="Founders Club" />);

    fireEvent.click(screen.getByRole("button", { name: "Send feedback" }));
    const sheet = screen.getByRole("dialog", { name: "Add your email to send Feedback" });
    fireEvent.change(within(sheet).getByRole("textbox", { name: "Email" }), { target: { value: "sam@example.com" } });
    fireEvent.click(within(sheet).getByRole("button", { name: "Email me a code" }));
    fireEvent.change(await within(sheet).findByRole("textbox", { name: "Digit 1" }), { target: { value: "123456" } });
    fireEvent.click(await screen.findByRole("button", { name: "Done" }));

    const feedback = await screen.findByRole("dialog", { name: "Send feedback" });
    expect(feedback).toHaveTextContent("We'll reply to: sam@example.com");
    expect(feedback).toHaveClass("translate-y-0"); // open, not slid away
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
    render(<TopHeader clubName="Founders Club" />);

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
    render(<TopHeader clubName="Founders Club" />);

    fireEvent.click(screen.getByRole("button", { name: "Send feedback" }));

    expect(screen.queryByRole("dialog", { name: /add your email/i })).not.toBeInTheDocument();
    const feedback = screen.getByRole("dialog", { name: "Send feedback" });
    expect(feedback).toHaveTextContent("sam@example.com");
    expect(feedback).toHaveClass("translate-y-0");
  });
});
