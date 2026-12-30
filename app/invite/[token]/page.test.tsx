/**
 * The Invite page (#67). It stays public: a newcomer sees whose history it is
 * and gets in with one tap, as a Guest, with no email or password. A phone
 * whose Guest still works signs back in first. An unknown, used or expired
 * Invite says so and says to ask for a new one. Every name is made up.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import { render, screen, within } from "@testing-library/react";

const redirect = jest.fn((to: string) => {
  throw new Error(`redirect:${to}`);
});
jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: jest.fn(), refresh: jest.fn() }),
  redirect: (to: string) => redirect(to),
}));

let cookieNames: string[] = [];
jest.mock("next/headers", () => ({
  cookies: async () => ({ has: (name: string) => cookieNames.includes(name) }),
}));
jest.mock("next-auth/react", () => ({ signIn: jest.fn() }));
jest.mock("next-auth", () => ({ getServerSession: jest.fn() }));
jest.mock("@/lib/auth", () => ({ authOptions: {} }));
jest.mock("@/lib/db", () => ({
  prisma: {
    inviteToken: { findUnique: jest.fn() },
    club: { findUnique: jest.fn() },
    clubMember: { findUnique: jest.fn() },
    user: { findUnique: jest.fn() },
    matchParticipant: { count: jest.fn(), findMany: jest.fn() },
  },
}));

import { getServerSession } from "next-auth";
import { prisma } from "@/lib/db";
import InvitePage from "./page";

const TOKEN = "tok-1";

function anInvite(extra: Record<string, unknown> = {}) {
  return {
    id: "inv-1",
    playerId: "p-jo",
    invitedByUserId: "u-kit",
    expiresAt: new Date(Date.now() + 86_400_000),
    claimedAt: null,
    player: { id: "p-jo", displayName: "Jo Lane", rating: 1000, winPct: 0.5, userId: null, claimed: false, deletedAt: null },
    invitedBy: { id: "u-kit", displayName: "Kit Marsh" },
    ...extra,
  };
}

async function open() {
  render(await InvitePage({ params: Promise.resolve({ token: TOKEN }) }));
}

const NOW = new Date("2026-12-30T17:00:00Z");

/** A Match Jo Lane played, as the database gives it: Jo and a partner on Team 1. */
function played(day: string, [mine, theirs]: [number, number], partner: string, opponents: [string, string]) {
  const name = (displayName: string) => ({ displayName });
  return {
    team: 1,
    playerId: "p-jo",
    match: {
      matchDate: new Date(`${day}T18:00:00Z`),
      participants: [
        { team: 1, playerId: "p-jo", player: name("Jo Lane") },
        { team: 1, playerId: `p-${partner}`, player: name(partner) },
        { team: 2, playerId: `p-${opponents[0]}`, player: name(opponents[0]) },
        { team: 2, playerId: `p-${opponents[1]}`, player: name(opponents[1]) },
      ],
      games: [{ gameOrder: 1, team1Score: mine, team2Score: theirs }],
    },
  };
}

/** Jo Lane's Matches, newest first, as the database orders them. */
const JOS_MATCHES = [
  played("2026-12-19", [11, 7], "Kit Marsh", ["Lee Ortiz", "Max Hale"]),
  played("2026-12-12", [9, 11], "Kit Marsh", ["Ash Dunn", "Max Hale"]),
  played("2026-12-05", [11, 5], "Rae Moss", ["Kit Marsh", "Lee Ortiz"]),
  played("2026-11-28", [11, 3], "Rae Moss", ["Lee Ortiz", "Ash Dunn"]),
  played("2026-11-21", [4, 11], "Rae Moss", ["Lee Ortiz", "Ash Dunn"]),
  played("2026-11-14", [11, 9], "Rae Moss", ["Lee Ortiz", "Ash Dunn"]),
  played("2026-11-07", [11, 8], "Rae Moss", ["Lee Ortiz", "Ash Dunn"]),
];

/** The Accounts in play: the inviter, Kit Marsh, and anyone else given here, by id. */
function accounts(others: Record<string, unknown> = {}) {
  const all: Record<string, unknown> = {
    "u-kit": { id: "u-kit", player: { id: "p-kit", displayName: "Kit Marsh", deletedAt: null } },
    ...others,
  };
  jest.mocked(prisma.user.findUnique).mockImplementation((async (args: { where: { id: string } }) => all[args.where.id] ?? null) as never);
}

/** Jo has 14 Matches, together with the inviter in `together` of them. */
function matchesOf(together: number) {
  jest.mocked(prisma.matchParticipant.count).mockImplementation((async (args: { where: { match: { participants?: unknown } } }) =>
    args.where.match.participants ? together : 14) as never);
  jest.mocked(prisma.matchParticipant.findMany).mockImplementation((async (args: { take: number }) =>
    JOS_MATCHES.slice(0, args.take)) as never);
}

const marks = (el: HTMLElement) => within(el).getAllByRole("img").map((mark) => mark.getAttribute("aria-label"));

beforeEach(() => {
  jest.clearAllMocks();
  cookieNames = [];
  jest.mocked(getServerSession).mockResolvedValue(null);
  jest.mocked(prisma.inviteToken.findUnique).mockResolvedValue(anInvite() as never);
  jest.mocked(prisma.club.findUnique).mockResolvedValue({ deletedAt: null, mergedIntoId: null } as never);
  jest.mocked(prisma.clubMember.findUnique).mockResolvedValue({ leftAt: null } as never);
  jest.mocked(prisma.user.findUnique).mockResolvedValue(null);
  jest.mocked(prisma.matchParticipant.count).mockResolvedValue(4 as never);
  jest.mocked(prisma.matchParticipant.findMany).mockResolvedValue([]);
});

describe("the Player first (#130)", () => {
  beforeEach(() => {
    jest.useFakeTimers({ now: NOW, doNotFake: ["setTimeout", "setInterval", "setImmediate", "nextTick", "queueMicrotask", "clearTimeout", "clearInterval", "clearImmediate"] });
    matchesOf(3);
    accounts();
  });
  afterEach(() => jest.useRealTimers());

  it("signed out: who invited them, the question, the Player's card, their 3 latest Matches, then the way in", async () => {
    jest.mocked(prisma.inviteToken.findUnique).mockResolvedValue(
      anInvite({ player: { ...anInvite().player, rating: 1042.4, winPct: 0.57 } }) as never,
    );
    await open();

    expect(screen.getByText("Kit Marsh invited you · 3 Matches together")).toHaveClass("text-caption", "text-meta");
    expect(screen.getByRole("heading", { level: 1, name: "Is this you?" })).toHaveClass("text-title");

    const card = screen.getByRole("heading", { level: 2, name: "Jo Lane" }).closest(".card") as HTMLElement;
    expect(within(card).getByText("Unclaimed")).toBeInTheDocument();
    expect(within(card).getByText("1,042")).toHaveClass("text-big");
    expect(within(card).getByText("Rating")).toBeInTheDocument();
    expect(within(card).getByText("14 Matches · 57% Win Rate")).toBeInTheDocument();
    expect(within(card).getByText("Last 7")).toBeInTheDocument();
    // Oldest on the left, so the newest Match ends the line.
    expect(marks(card)).toEqual(["Win", "Win", "Loss", "Win", "Win", "Loss", "Win"]);

    const recent = screen.getByRole("list", { name: "Recent Matches" });
    const rows = within(recent).getAllByRole("listitem");
    expect(rows.map((row) => row.textContent)).toEqual([
      "W11–7 with Kit Marshvs Lee Ortiz & Max Hale · Dec 19",
      "L9–11 with Kit Marshvs Ash Dunn & Max Hale · Dec 12",
      "W11–5 with Rae Mossvs Kit Marsh & Lee Ortiz · Dec 5",
    ]);
    expect(marks(recent)).toEqual(["Win", "Loss", "Win"]);

    expect(screen.getByRole("button", { name: "Yes, this is me" })).toHaveClass("bg-action");
    expect(screen.getByText("No email needed. You can add one later.")).toBeInTheDocument();
    expect(screen.getByText("Already have an Account?")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", `/sign-in?inviteToken=${TOKEN}`);

    // Vector's own type: none of the old mono look.
    expect(document.querySelector(".font-mono")).toBeNull();
  });

  it("says Matches together only when they have played together", async () => {
    matchesOf(0);
    await open();
    expect(screen.getByText("Kit Marsh invited you")).toBeInTheDocument();
    expect(screen.queryByText(/together/)).not.toBeInTheDocument();
  });

  it("signed in with a Player of their own: asks whether this one is also them, and whose Matches it joins", async () => {
    jest.mocked(getServerSession).mockResolvedValue({ user: { id: "u-sam" } } as never);
    accounts({ "u-sam": { id: "u-sam", player: { id: "p-sam", displayName: "Sam Rivera", deletedAt: null } } });
    await open();

    expect(screen.getByText("Kit Marsh invited you · 3 Matches together")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: "Is Jo Lane also you?" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "Jo Lane" })).toBeInTheDocument();
    expect(within(screen.getByRole("list", { name: "Recent Matches" })).getAllByRole("listitem")).toHaveLength(3);
    expect(screen.getByText("Their Matches join", { exact: false })).toHaveTextContent("Their Matches join Sam Rivera's.");
    expect(screen.getByRole("button", { name: "Yes, add my Matches" })).toHaveClass("bg-action");
    expect(screen.getByRole("link", { name: "Not me" })).toHaveAttribute("href", "/command");
    expect(screen.queryByRole("link", { name: "Sign in" })).not.toBeInTheDocument();
    expect(document.querySelector(".font-mono")).toBeNull();
  });

  it("signed in with no Player yet: asks whether this is them", async () => {
    jest.mocked(getServerSession).mockResolvedValue({ user: { id: "u-new" } } as never);
    accounts({ "u-new": { id: "u-new", player: null } });
    await open();

    expect(screen.getByRole("heading", { level: 1, name: "Is this you?" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Yes, this is me" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Not me" })).toHaveAttribute("href", "/command");
    expect(screen.queryByText("No email needed. You can add one later.")).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Sign in" })).not.toBeInTheDocument();
  });

  it("opened by whoever made it: says who to send it to, with nothing to press", async () => {
    jest.mocked(getServerSession).mockResolvedValue({ user: { id: "u-kit" } } as never);
    await open();

    expect(screen.getByText("You invited Jo Lane")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: "Send this to Jo Lane" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "Jo Lane" })).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Not me" })).not.toBeInTheDocument();
  });

  it.each([
    ["Used", { claimedAt: new Date("2026-12-20T12:00:00Z") }, "This Invite has already been used"],
    ["Expired", { expiresAt: new Date("2026-12-29T12:00:00Z") }, "This Invite has expired"],
  ])("%s: an empty screen saying who to ask, with Sign in at the bottom", async (_, extra, title) => {
    jest.mocked(prisma.inviteToken.findUnique).mockResolvedValue(anInvite(extra) as never);
    await open();

    const empty = screen.getByRole("heading", { level: 2, name: title }).closest(".card") as HTMLElement;
    expect(within(empty).getByText("Ask Kit Marsh for a new one.")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { level: 1 })).not.toBeInTheDocument();
    expect(screen.getByText("Already have an Account?")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/sign-in");
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("doesn't offer Sign in on a used Invite to someone already signed in", async () => {
    jest.mocked(getServerSession).mockResolvedValue({ user: { id: "u-sam" } } as never);
    jest.mocked(prisma.inviteToken.findUnique).mockResolvedValue(anInvite({ claimedAt: new Date("2026-12-20T12:00:00Z") }) as never);
    await open();

    expect(screen.getByRole("heading", { level: 2, name: "This Invite has already been used" })).toBeInTheDocument();
    expect(screen.queryByText("Already have an Account?")).not.toBeInTheDocument();
  });
});

describe("signed out", () => {
  it("offers to get in as the Invite's Player with one tap, with no email or password", async () => {
    await open();

    expect(screen.getByRole("button", { name: "Yes, this is me" })).toBeInTheDocument();
    expect(screen.getByText("No email needed. You can add one later.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", `/sign-in?inviteToken=${TOKEN}`);
    expect(screen.queryByRole("link", { name: /Create account/ })).not.toBeInTheDocument();
  });

  it("signs a phone's Guest back in first, so it doesn't become a second Guest", async () => {
    cookieNames = ["vector_guest"];

    await expect(open()).rejects.toThrow(`redirect:/sign-in/guest?next=${encodeURIComponent(`/invite/${TOKEN}`)}`);
  });
});

describe("an Invite that can't be used", () => {
  it("says an unknown link doesn't work", async () => {
    jest.mocked(prisma.inviteToken.findUnique).mockResolvedValue(null);

    await open();

    expect(screen.getByRole("heading", { name: "This Invite doesn't work" })).toBeInTheDocument();
    expect(screen.getByText("Ask whoever sent it for a new one.")).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("says one doesn't work when its Club was deleted, or its Player removed from the Club", async () => {
    jest.mocked(prisma.club.findUnique).mockResolvedValueOnce({ deletedAt: new Date(), mergedIntoId: null } as never);
    await open();
    expect(screen.getByRole("heading", { name: "This Invite doesn't work" })).toBeInTheDocument();

    jest.mocked(prisma.clubMember.findUnique).mockResolvedValueOnce({ leftAt: new Date() } as never);
    await open();
    expect(screen.getAllByRole("heading", { name: "This Invite doesn't work" })).toHaveLength(2);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("says a used one was used, and who to ask", async () => {
    jest.mocked(prisma.inviteToken.findUnique).mockResolvedValue(anInvite({ claimedAt: new Date() }) as never);

    await open();

    expect(screen.getByRole("heading", { name: "This Invite has already been used" })).toBeInTheDocument();
    expect(screen.getByText("Ask Kit Marsh for a new one.")).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("says an older Invite was used once its Player has been claimed", async () => {
    jest.mocked(prisma.inviteToken.findUnique).mockResolvedValue(
      anInvite({ player: { ...anInvite().player, userId: "u-jo", claimed: true } }) as never,
    );

    await open();

    expect(screen.getByRole("heading", { name: "This Invite has already been used" })).toBeInTheDocument();
    expect(screen.getByText("Ask Kit Marsh for a new one.")).toBeInTheDocument();
  });

  it("says an expired one expired, and who to ask", async () => {
    jest.mocked(prisma.inviteToken.findUnique).mockResolvedValue(anInvite({ expiresAt: new Date(Date.now() - 1000) }) as never);

    await open();

    expect(screen.getByRole("heading", { name: "This Invite has expired" })).toBeInTheDocument();
    expect(screen.getByText("Ask Kit Marsh for a new one.")).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});
