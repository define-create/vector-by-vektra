/**
 * The Admin's join link screen (#59): the link with copy and share buttons,
 * its QR code, and Replace link. Before its first share, the Club's name can
 * be edited, and a Guest Admin is asked to add their email (#84).
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

jest.mock("qrcode", () => ({
  toString: jest.fn(async (text: string) => `<svg data-text="${text}"></svg>`),
}));

const refresh = jest.fn();
jest.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
let guest = false;
jest.mock("next-auth/react", () => ({
  useSession: () => ({ data: { user: { id: "u-alex", guest } }, status: "authenticated" }),
  signIn: jest.fn(),
}));

import AdminJoinLinkPage from "./page";

const FIRST = "https://vector.example/join/first-token";
const SECOND = "https://vector.example/join/second-token";

const writeText = jest.fn();
const share = jest.fn();
let current: string;
let clubName: string;
/** When the link was first shared; null while it never was. */
let sharedAt: string | null;

const reply = (status: number, body: unknown) => ({ ok: status < 400, status, json: async () => body });

beforeEach(() => {
  jest.clearAllMocks();
  window.localStorage.clear();
  current = FIRST;
  clubName = "Founders Club";
  sharedAt = "2026-12-01";
  guest = false;
  Object.assign(navigator, { clipboard: { writeText }, share });
  writeText.mockResolvedValue(undefined);
  share.mockResolvedValue(undefined);
  global.fetch = jest.fn(async (url: string, init?: RequestInit) => {
    if (url === "/api/admin/club/join-link/shared") {
      const first = sharedAt === null;
      sharedAt ??= "now";
      return reply(200, { first });
    }
    if (url === "/api/admin/club") {
      const name = (JSON.parse(String(init?.body)) as { name: string }).name.trim();
      if (!name) return reply(400, { error: "Enter the Club's name, up to 60 characters." });
      clubName = name;
      return reply(200, { clubName });
    }
    if (init?.method === "POST") current = SECOND;
    return reply(200, { clubId: "club-alex", clubName, url: current, shared: sharedAt !== null });
  }) as unknown as typeof fetch;
});

const sharedCalls = () => jest.mocked(global.fetch).mock.calls.filter(([url]) => url === "/api/admin/club/join-link/shared");

it("shows the Club's join link and its QR code", async () => {
  render(<AdminJoinLinkPage />);

  expect(await screen.findByText(FIRST)).toBeInTheDocument();
  expect(screen.getByText("Founders Club")).toBeInTheDocument();
  const qr = await screen.findByRole("img", { name: "QR code for the join link" });
  expect(decodeURIComponent(qr.getAttribute("src")!)).toContain(`data-text="${FIRST}"`);
});

it("copies the link", async () => {
  render(<AdminJoinLinkPage />);
  fireEvent.click(await screen.findByRole("button", { name: "Copy" }));

  expect(writeText).toHaveBeenCalledWith(FIRST);
  expect(await screen.findByRole("button", { name: "Copied" })).toBeInTheDocument();
});

it("shares the link", async () => {
  render(<AdminJoinLinkPage />);
  fireEvent.click(await screen.findByRole("button", { name: "Share" }));

  expect(share).toHaveBeenCalledWith({ title: "Join Founders Club on Vector", url: FIRST });
});

it("replaces the link after saying the old one stops working", async () => {
  render(<AdminJoinLinkPage />);
  fireEvent.click(await screen.findByRole("button", { name: "Replace link" }));

  expect(screen.getByText(/the old link and QR code stop working at once/i)).toBeInTheDocument();
  expect(global.fetch).not.toHaveBeenCalledWith("/api/admin/club/join-link", { method: "POST" });

  fireEvent.click(screen.getByRole("button", { name: "Replace" }));

  await waitFor(() => expect(global.fetch).toHaveBeenCalledWith("/api/admin/club/join-link", { method: "POST" }));
  expect(await screen.findByText(SECOND)).toBeInTheDocument();
  expect(screen.queryByText(FIRST)).not.toBeInTheDocument();
});

it("keeps the link when replacing is cancelled", async () => {
  render(<AdminJoinLinkPage />);
  fireEvent.click(await screen.findByRole("button", { name: "Replace link" }));
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

  expect(screen.getByText(FIRST)).toBeInTheDocument();
  expect(global.fetch).toHaveBeenCalledTimes(1);
});

describe("the first share (#84)", () => {
  beforeEach(() => {
    sharedAt = null;
    clubName = "Alex Rivera's games";
  });

  it("offers to edit the Club's name until the link is first shared", async () => {
    render(<AdminJoinLinkPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Edit name" }));
    const box = screen.getByRole("textbox", { name: "Club name" });
    expect(box).toHaveValue("Alex Rivera's games");

    fireEvent.change(box, { target: { value: "Harbour Paddlers" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(await screen.findByText("Harbour Paddlers")).toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: "Club name" })).not.toBeInTheDocument();
    expect(refresh).toHaveBeenCalled();
  });

  it("says why a name can't be used, and keeps the old one", async () => {
    render(<AdminJoinLinkPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Edit name" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Club name" }), { target: { value: "  " } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(await screen.findByText("Enter the Club's name, up to 60 characters.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByText("Alex Rivera's games")).toBeInTheDocument();
  });

  it("ends the offer once the link is copied", async () => {
    render(<AdminJoinLinkPage />);
    expect(await screen.findByRole("button", { name: "Edit name" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Copy" }));
    await waitFor(() => expect(screen.queryByRole("button", { name: "Edit name" })).not.toBeInTheDocument());
  });

  it("notes the first copy, once", async () => {
    render(<AdminJoinLinkPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Copy" }));
    await waitFor(() => expect(sharedCalls()).toHaveLength(1));
    fireEvent.click(await screen.findByRole("button", { name: "Copied" }));
    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(2));
    expect(sharedCalls()).toHaveLength(1);
  });

  it("doesn't count a share sheet closed without sharing", async () => {
    share.mockRejectedValue(new Error("AbortError"));
    render(<AdminJoinLinkPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Share" }));
    await waitFor(() => expect(share).toHaveBeenCalled());
    expect(sharedCalls()).toHaveLength(0);
  });

  it("no longer offers the edit once the link was shared", async () => {
    sharedAt = "2026-12-01";
    render(<AdminJoinLinkPage />);
    expect(await screen.findByText(FIRST)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Edit name" })).not.toBeInTheDocument();
  });
});

describe("a Guest Admin's email prompt (#84)", () => {
  beforeEach(() => {
    sharedAt = null;
    guest = true;
  });

  it("asks a Guest to add their email on the first share, and opens the code flow", async () => {
    render(<AdminJoinLinkPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Share" }));

    expect(await screen.findByText(/doesn't depend on this phone/i)).toBeInTheDocument();
    expect(share).toHaveBeenCalled(); // sharing went ahead

    // It's never in the way: sharing and copying still work while it's up.
    fireEvent.click(screen.getByRole("button", { name: "Share" }));
    fireEvent.click(screen.getByRole("button", { name: "Copy" }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(FIRST));
    expect(share).toHaveBeenCalledTimes(2);

    fireEvent.click(screen.getByRole("button", { name: "Add your email" }));
    expect(screen.getByRole("dialog", { name: "Add your email" })).toBeInTheDocument();
  });

  it("can be dismissed", async () => {
    render(<AdminJoinLinkPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Copy" }));
    fireEvent.click(await screen.findByRole("button", { name: "Not now" }));
    expect(screen.queryByText(/doesn't depend on this phone/i)).not.toBeInTheDocument();
    expect(writeText).toHaveBeenCalledWith(FIRST);
  });

  it("asks on this phone's first share, even when someone else shared the link before", async () => {
    sharedAt = "2026-12-01";
    render(<AdminJoinLinkPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Copy" }));
    expect(await screen.findByText(/doesn't depend on this phone/i)).toBeInTheDocument();
  });

  it("isn't asked again on this phone", async () => {
    const { unmount } = render(<AdminJoinLinkPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Copy" }));
    fireEvent.click(await screen.findByRole("button", { name: "Not now" }));
    unmount();

    render(<AdminJoinLinkPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Copy" }));
    expect(await screen.findByRole("button", { name: "Copied" })).toBeInTheDocument();
    expect(screen.queryByText(/doesn't depend on this phone/i)).not.toBeInTheDocument();
  });

  it("isn't shown to an Admin with an email", async () => {
    guest = false;
    render(<AdminJoinLinkPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Copy" }));
    await waitFor(() => expect(sharedCalls()).toHaveLength(1));
    expect(screen.queryByText(/doesn't depend on this phone/i)).not.toBeInTheDocument();
  });
});
