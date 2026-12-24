/**
 * The join page (#59, #60): a newcomer types only their name and is in as a
 * Guest; someone signed in joins with one tap; a replaced link says to ask a
 * member. Every name is made up.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

const push = jest.fn();
const redirect = jest.fn((to: string) => {
  throw new Error(`redirect:${to}`);
});
jest.mock("next/navigation", () => ({
  useRouter: () => ({ push, refresh: jest.fn() }),
  redirect: (to: string) => redirect(to),
}));

let cookieNames: string[] = [];
jest.mock("next/headers", () => ({
  cookies: async () => ({ has: (name: string) => cookieNames.includes(name) }),
}));

const signIn = jest.fn();
jest.mock("next-auth/react", () => ({ signIn: (...args: unknown[]) => signIn(...args) }));

jest.mock("next-auth", () => ({ getServerSession: jest.fn() }));
jest.mock("@/lib/auth", () => ({ authOptions: {} }));
jest.mock("@/lib/db", () => ({ prisma: {} }));
jest.mock("@/lib/services/join-link", () => ({
  ...jest.requireActual("@/lib/services/join-link"),
  clubForJoinToken: jest.fn(),
}));

import { getServerSession } from "next-auth";
import { clubForJoinToken } from "@/lib/services/join-link";
import JoinPage from "./page";

const fetchMock = jest.fn();

async function open(token = "live-token") {
  render(await JoinPage({ params: Promise.resolve({ token }) }));
}

beforeEach(() => {
  jest.clearAllMocks();
  cookieNames = [];
  localStorage.clear();
  global.fetch = fetchMock as unknown as typeof fetch;
  jest.mocked(clubForJoinToken).mockResolvedValue({ id: "founders-club", name: "Founders Club" });
  jest.mocked(getServerSession).mockResolvedValue(null);
  signIn.mockResolvedValue({ ok: true, error: null });
});

describe("signed out", () => {
  it("joins with only a name, as a Guest, and goes Home", async () => {
    fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({ status: "guest", clubName: "Founders Club" }) });
    await open();

    expect(screen.getByRole("heading", { name: "Join Founders Club" })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Your name"), { target: { value: "Sam Rivera" } });
    fireEvent.click(screen.getByRole("button", { name: "Join" }));

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/join",
        expect.objectContaining({ method: "POST", body: JSON.stringify({ token: "live-token", name: "Sam Rivera" }) }),
      ),
    );
    await waitFor(() => expect(signIn).toHaveBeenCalledWith("guest", { redirect: false }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/command"));
  });

  it("offers members with an Account a way to sign in, coming back here after", async () => {
    await open();
    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/sign-in?next=%2Fjoin%2Flive-token");
  });

  it("says why joining was refused", async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 410,
      json: async () => ({ error: "This link no longer works. Ask a member for the current one." }),
    });
    await open();
    fireEvent.change(screen.getByLabelText("Your name"), { target: { value: "Sam" } });
    fireEvent.click(screen.getByRole("button", { name: "Join" }));

    expect(await screen.findByText("This link no longer works. Ask a member for the current one.")).toBeInTheDocument();
    expect(signIn).not.toHaveBeenCalled();
  });
});

describe('"Is this you?" (#61)', () => {
  const nameMatch = (found: { account: boolean; unclaimed: boolean; guest: boolean }) => ({
    ok: true,
    status: 200,
    json: async () => ({ status: "name_match", clubName: "Founders Club", name: "Ed Park", found }),
  });
  const guestMade = { ok: true, status: 200, json: async () => ({ status: "guest", clubName: "Founders Club" }) };

  async function joinAs(name: string) {
    await open();
    fireEvent.change(screen.getByLabelText("Your name"), { target: { value: name } });
    fireEvent.click(screen.getByRole("button", { name: "Join" }));
  }

  it("offers a Member with an Account their way in: signing in with their email", async () => {
    fetchMock.mockResolvedValueOnce(nameMatch({ account: true, unclaimed: false, guest: false }));
    await joinAs("Ed Park");

    expect(await screen.findByRole("heading", { name: "Is this you?" })).toBeInTheDocument();
    expect(screen.getByText("Someone in Founders Club is already called Ed Park.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Sign in with your email" })).toHaveAttribute(
      "href",
      "/sign-in?next=%2Fjoin%2Flive-token",
    );
    expect(screen.queryByText(/Invite/)).not.toBeInTheDocument();
    expect(signIn).not.toHaveBeenCalled();
  });

  it("tells an Unclaimed Member to ask for their Invite", async () => {
    fetchMock.mockResolvedValueOnce(nameMatch({ account: false, unclaimed: true, guest: false }));
    await joinAs("Ed Park");

    expect(await screen.findByText("If that's you, ask a member or Admin for your Invite.")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Sign in with your email" })).not.toBeInTheDocument();
  });

  it("tells a Guest on another phone to ask an Admin", async () => {
    fetchMock.mockResolvedValueOnce(nameMatch({ account: false, unclaimed: false, guest: true }));
    await joinAs("Ed Park");

    expect(
      await screen.findByText("If you joined as a Guest on another phone, ask an Admin to reconnect you."),
    ).toBeInTheDocument();
  });

  it('carries on with "I\'m a different Ed Park", making a new Guest', async () => {
    fetchMock.mockResolvedValueOnce(nameMatch({ account: true, unclaimed: true, guest: false })).mockResolvedValueOnce(guestMade);
    await joinAs("Ed Park");

    fireEvent.click(await screen.findByRole("button", { name: "I'm a different Ed Park" }));

    await waitFor(() =>
      expect(fetchMock).toHaveBeenLastCalledWith(
        "/api/join",
        expect.objectContaining({
          body: JSON.stringify({ token: "live-token", name: "Ed Park", differentPerson: true }),
        }),
      ),
    );
    await waitFor(() => expect(signIn).toHaveBeenCalledWith("guest", { redirect: false }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/command"));
  });
});

it("signs a Guest whose session ended back in first, instead of making another Guest (#60)", async () => {
  cookieNames = ["vector_guest"];
  await expect(open()).rejects.toThrow("redirect:/sign-in/guest?next=%2Fjoin%2Flive-token");
});

describe("signed in", () => {
  beforeEach(() => {
    jest.mocked(getServerSession).mockResolvedValue({ user: { id: "u-riley", role: "user" } } as never);
    fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({ status: "joined", clubName: "Founders Club" }) });
  });

  it("joins with one tap, without a name, and goes Home", async () => {
    await open();
    expect(screen.queryByLabelText("Your name")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Join Founders Club" }));

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/join",
        expect.objectContaining({ body: JSON.stringify({ token: "live-token" }) }),
      ),
    );
    await waitFor(() => expect(push).toHaveBeenCalledWith("/command"));
    expect(signIn).not.toHaveBeenCalled();
  });

  it("sends an Account with no Player yet to find its name, which makes it a Member", async () => {
    fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({ status: "no_player", clubName: "Founders Club" }) });
    await open();
    fireEvent.click(screen.getByRole("button", { name: "Join Founders Club" }));

    await waitFor(() => expect(push).toHaveBeenCalledWith("/setup"));
  });
});

it("tells someone with a replaced or unknown link to ask a member", async () => {
  jest.mocked(clubForJoinToken).mockResolvedValue(null);
  await open("old-token");

  expect(screen.getByText("This link no longer works. Ask a member for the current one.")).toBeInTheDocument();
  expect(screen.queryByRole("button")).not.toBeInTheDocument();
});
