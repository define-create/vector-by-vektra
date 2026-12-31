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
import { buttonClass } from "@/components/Button";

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

it("says when the open Club is closed, in an Information notice with no title (#85, #143)", () => {
  render(<TopHeader clubName="Harbour Lane" clubs={[HARBOUR]} openClubId={HARBOUR.id} closed />);
  const words = screen.getByText("Harbour Lane is closed. Its history stays, but nothing new can be recorded.");
  const notice = words.closest(".card") as HTMLElement;
  expect(notice).not.toBeNull();
  expect(within(notice).getByRole("img", { name: "Information" })).toBeInTheDocument();
  expect(notice).toHaveTextContent(/^Harbour Lane is closed\. Its history stays, but nothing new can be recorded\.$/);
  // It isn't in reply to anything the Player did, so screen readers read it in place.
  expect(screen.queryByRole("status")).not.toBeInTheDocument();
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

describe("the switcher's menu (#143)", () => {
  const classesOf = (el: Element) => (el.getAttribute("class") ?? "").split(/\s+/);
  const openMenu = () => {
    mockSession = { user: { name: "Sam Rivera", role: "user" } };
    render(<TopHeader clubName="Founders Club" clubs={[FOUNDERS, RIVERSIDE]} openClubId={FOUNDERS.id} />);
    fireEvent.click(screen.getByRole("button", { name: /Founders Club/ }));
    return screen.getByRole("menu", { name: "Your Clubs" });
  };

  it("is a card with a shadow, 280px wide, centred under the Club", () => {
    const menu = openMenu();
    expect(classesOf(menu)).toEqual(
      expect.arrayContaining(["card", "p-0", "w-70", "top-full", "left-1/2", "-translate-x-1/2"]),
    );
    expect(classesOf(menu).some((c) => c.startsWith("shadow-"))).toBe(true);
  });

  it("dims the screen below the header to black at 45%, and closes when it's tapped", () => {
    openMenu();
    const dim = document.querySelector(".bg-black\\/45") as HTMLElement;
    expect(dim).not.toBeNull();
    expect(classesOf(dim)).toEqual(expect.arrayContaining(["fixed", "inset-x-0", "bottom-0"]));
    fireEvent.click(dim);
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });

  it("has 48px rows in 16px words, the open Club semibold with an emerald-400 check", () => {
    const menu = openMenu();
    const [founders, riverside] = within(menu).getAllByRole("menuitemradio");
    for (const row of [founders, riverside]) {
      expect(classesOf(row)).toEqual(expect.arrayContaining(["min-h-12", "text-body", "text-ink"]));
    }
    expect(founders).toHaveClass("font-semibold");
    expect(founders.querySelector("svg")).toHaveClass("text-action-text");
    expect(riverside).not.toHaveClass("font-semibold");
    expect(riverside.querySelector("svg")).toBeNull();
  });

  it("ends with Start another Club: a 48px row in emerald-400 semibold, with the plus", () => {
    const menu = openMenu();
    const start = within(menu).getByRole("menuitem", { name: "Start another Club" });
    expect(classesOf(start)).toEqual(expect.arrayContaining(["min-h-12", "text-action-text", "font-semibold"]));
    expect(start.querySelector("svg")).not.toBeNull();
    expect([...menu.querySelectorAll("[role^=menuitem]")].at(-1)).toBe(start);
  });

  it("turns into the Club name field, with Cancel and Start as Small buttons at its end", () => {
    openMenu();
    fireEvent.click(screen.getByRole("menuitem", { name: "Start another Club" }));
    const cancel = screen.getByRole("button", { name: "Cancel" });
    const start = screen.getByRole("button", { name: "Start" });
    expect(cancel).toHaveClass(...buttonClass({ kind: "secondary", small: true }).split(" "));
    expect(start).toHaveClass(...buttonClass({ kind: "main", small: true }).split(" "));
    expect(classesOf(cancel.parentElement!)).toEqual(expect.arrayContaining(["flex", "justify-end"]));
    expect(classesOf(cancel.closest("form")!)).toEqual(expect.arrayContaining(["card", "w-70"]));
  });
});

describe("the layout (#114)", () => {
  /** The smallest element holding both. */
  const commonParent = (a: HTMLElement, b: HTMLElement) => {
    let el: HTMLElement | null = a.parentElement;
    while (el && !el.contains(b)) el = el.parentElement;
    return el!;
  };
  const classesOf = (el: Element) => (el.getAttribute("class") ?? "").split(/\s+/);

  it("puts the 12px zinc-300 wordmark on its own row above the Club, centred, 60px from each edge", () => {
    render(<TopHeader clubName="Founders Club" clubs={[FOUNDERS, RIVERSIDE]} openClubId={FOUNDERS.id} />);
    const wordmark = screen.getByText("Vector");
    const club = screen.getByRole("button", { name: /Founders Club/ });
    expect(wordmark).toHaveStyle({ fontSize: "12px" });
    expect(wordmark).toHaveClass("text-sub");
    expect(Boolean(wordmark.compareDocumentPosition(club) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(true);
    expect(classesOf(commonParent(wordmark, club))).toEqual(
      expect.arrayContaining(["absolute", "inset-x-15", "flex-col", "items-center", "justify-center"]),
    );
  });

  it("is 64px tall, with no line under it", () => {
    render(<TopHeader clubName="Founders Club" />);
    const header = screen.getByRole("banner");
    expect(classesOf(header)).not.toContain("border-b");
    expect(classesOf(header.firstElementChild!)).toContain("h-16");
  });

  it("shows the Club in 18px semibold zinc-50 with a zinc-400 chevron, cut short with \"…\" when long", () => {
    render(<TopHeader clubName="The Riverside Tuesday Evening Pickleball Club" clubs={[FOUNDERS, RIVERSIDE]} openClubId={FOUNDERS.id} />);
    const club = screen.getByRole("button", { name: /Riverside Tuesday/ });
    const name = screen.getByText("The Riverside Tuesday Evening Pickleball Club");
    expect(classesOf(name)).toEqual(expect.arrayContaining(["truncate", "text-headline", "text-ink"]));
    expect(classesOf(club)).toEqual(expect.arrayContaining(["max-w-full", "min-w-0"]));
    expect(classesOf(club.querySelector("svg")!)).toContain("text-meta");
  });

  it("cuts a long Club name short when it isn't a switcher too", () => {
    mockSession = { user: { name: "Sam", role: "user", guest: true } };
    render(<TopHeader clubName="The Riverside Tuesday Evening Pickleball Club" clubs={[FOUNDERS]} openClubId={FOUNDERS.id} />);
    expect(screen.queryByRole("button", { name: /Riverside Tuesday/ })).not.toBeInTheDocument();
    const name = screen.getByText("The Riverside Tuesday Evening Pickleball Club");
    expect(classesOf(name)).toEqual(expect.arrayContaining(["truncate", "max-w-full", "text-headline", "text-ink"]));
  });

  it("holds the 13px wordmark alone when there's no Club yet", () => {
    render(<TopHeader clubName={null} />);
    const wordmark = screen.getByText("Vector");
    expect(wordmark).toHaveStyle({ fontSize: "13px" });
    expect(wordmark).toHaveClass("text-ink");
  });

  it("shows the Admin gear on the left to Admins: a 22px zinc-400 icon, 40px to tap", () => {
    mockSession = { user: { name: "Sam Rivera", role: "admin" } };
    render(<TopHeader clubName="Founders Club" />);
    const gear = screen.getByRole("link", { name: "Admin" });
    expect(gear).toHaveAttribute("href", "/admin");
    expect(classesOf(gear)).toEqual(expect.arrayContaining(["size-10", "text-meta"]));
    expect(gear.querySelector("svg")).toHaveAttribute("width", "22");
    expect(Boolean(gear.compareDocumentPosition(screen.getByText("Vector")) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(true);
  });

  it("shows no gear to anyone else", () => {
    mockSession = { user: { name: "Sam Rivera", role: "user" } };
    render(<TopHeader clubName="Founders Club" />);
    expect(screen.queryByRole("link", { name: "Admin" })).not.toBeInTheDocument();
  });

  it.each([
    ["Riley Chen", "RC"],
    ["Riley", "R"],
    ["kit van moss", "KV"],
    ["  Jo   Lane ", "JL"],
    ["(Riley) - Chen", "RC"],
  ])("shows %s's initials, %s, on a round 36px zinc-800 Profile button", (name, initials) => {
    render(<TopHeader clubName="Founders Club" nickname={name} />);
    const profile = screen.getByRole("link", { name: "Profile" });
    expect(profile).toHaveAttribute("href", "/profile");
    expect(profile).toHaveTextContent(initials);
    expect(profile.textContent).toBe(initials);
    expect(classesOf(profile)).toEqual(
      expect.arrayContaining(["size-9", "rounded-full", "bg-raised", "text-zinc-200", "text-caption", "font-semibold"]),
    );
  });

  it.each([null, "", "  ", "--"])("shows the user icon on the Profile button when there's no name to use (%p)", (name) => {
    render(<TopHeader clubName="Founders Club" nickname={name} />);
    const profile = screen.getByRole("link", { name: "Profile" });
    expect(profile.textContent).toBe("");
    expect(profile.querySelector("svg")).not.toBeNull();
  });

  it("has no Feedback button: Feedback is on Profile", () => {
    mockSession = { user: { name: "Sam", role: "user", guest: false, email: "sam@example.com" } };
    render(<TopHeader clubName="Founders Club" />);
    expect(screen.queryByRole("button", { name: "Send feedback" })).not.toBeInTheDocument();
  });
});
