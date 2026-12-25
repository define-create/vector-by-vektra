/**
 * Admin Merge review requests page (#64): each waiting request shows both Players
 * and their Matches, with Approve and Decline. Every name is made up.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import { fireEvent, render, screen, within } from "@testing-library/react";
import AdminMergeRequestsPage, { type MergeRequestRow } from "./page";

const request = (over: Partial<MergeRequestRow> = {}): MergeRequestRow => ({
  id: "req-1",
  reason: "The Guest claimed a Player with an Invite, and the Account already has a Player with history.",
  createdAt: "2026-12-20T15:00:00.000Z",
  keep: {
    playerId: "p-sam",
    name: "Sam Rivera",
    account: "Sam Rivera",
    guest: false,
    inviteClaimed: false,
    matchCount: 14,
    matches: [
      { id: "m-2", date: "2026-12-19T23:00:00.000Z", result: "Jo & Sam Rivera beat Kit & Lee 11–7" },
      { id: "m-1", date: "2026-12-12T23:00:00.000Z", result: "Jo & Sam Rivera beat Kit & Max 11–7" },
    ],
  },
  merge: {
    playerId: "p-sam-invite",
    name: "Sam R",
    account: "Sam R",
    guest: true,
    inviteClaimed: true,
    matchCount: 1,
    matches: [{ id: "m-3", date: "2026-11-30T23:00:00.000Z", result: "Jo & Sam R beat Ash & Kit 11–7" }],
  },
  ...over,
});

let list: MergeRequestRow[];
let replies: { status: number; body: object }[];
let sent: { url: string; body: object }[];

beforeEach(() => {
  jest.useFakeTimers({ now: new Date("2026-12-21T15:00:00Z"), doNotFake: ["nextTick", "setImmediate", "queueMicrotask"] });
  list = [request()];
  replies = [];
  sent = [];
  global.fetch = jest.fn(async (url: string, init?: RequestInit) => {
    const reply = (status: number, body: object) => ({ ok: status < 400, status, json: async () => body });
    if (init?.method === "POST") {
      sent.push({ url, body: JSON.parse(init.body as string) });
      const next = replies.shift() ?? { status: 200, body: { ok: true, message: "Done." } };
      if (next.status === 200) list = [];
      return reply(next.status, next.body);
    }
    return reply(200, { requests: list });
  }) as unknown as jest.Mock;
});
afterEach(() => jest.useRealTimers());

const card = async () => screen.findByRole("listitem", { name: /Sam R into Sam Rivera/ });

it("lists each waiting request with its reason, both Players, their Accounts and their Matches", async () => {
  render(<AdminMergeRequestsPage />);
  const item = await card();

  expect(within(item).getByText(list[0].reason)).toBeInTheDocument();

  const keep = within(item).getByRole("group", { name: "Keeps" });
  expect(within(keep).getByText("Sam Rivera", { selector: "h3" })).toBeInTheDocument();
  expect(within(keep).getByText("14 Matches · Account: Sam Rivera")).toBeInTheDocument();
  expect(within(keep).getByText("Jo & Sam Rivera beat Kit & Lee 11–7")).toBeInTheDocument();
  expect(within(keep).getByText("Jo & Sam Rivera beat Kit & Max 11–7")).toBeInTheDocument();
  expect(within(keep).getByText("Showing the newest 2")).toBeInTheDocument();

  const merge = within(item).getByRole("group", { name: "Merges in" });
  expect(within(merge).getByText("Sam R", { selector: "h3" })).toBeInTheDocument();
  expect(within(merge).getByText("1 Match · Guest · Claimed with an Invite")).toBeInTheDocument();
  expect(within(merge).getByText("Jo & Sam R beat Ash & Kit 11–7")).toBeInTheDocument();
});

it("says when nothing is waiting", async () => {
  list = [];
  render(<AdminMergeRequestsPage />);
  expect(await screen.findByText("No merge review requests waiting.")).toBeInTheDocument();
});

it("asks before Approve, then merges and takes the request off the list", async () => {
  replies = [{ status: 200, body: { ok: true, message: "Merged Sam R into Sam Rivera." } }];
  render(<AdminMergeRequestsPage />);
  const item = await card();

  fireEvent.click(within(item).getByRole("button", { name: "Approve" }));
  expect(within(item).getByText("Merge Sam R into Sam Rivera? All of Sam R's Matches move to Sam Rivera. This can't be undone.")).toBeInTheDocument();
  expect(sent).toEqual([]);

  fireEvent.click(within(item).getByRole("button", { name: "Merge" }));

  expect(await screen.findByRole("status")).toHaveTextContent("Merged Sam R into Sam Rivera.");
  expect(sent).toEqual([{ url: "/api/admin/merge-requests/req-1", body: { decision: "approve" } }]);
  expect(await screen.findByText("No merge review requests waiting.")).toBeInTheDocument();
});

it("asks before Decline, saying the Invite-claimed Player goes back to Unclaimed", async () => {
  replies = [{ status: 200, body: { ok: true, message: "Declined. Sam R is Unclaimed again." } }];
  render(<AdminMergeRequestsPage />);
  const item = await card();

  fireEvent.click(within(item).getByRole("button", { name: "Decline" }));
  expect(within(item).getByText("Decline? Sam R goes back to Unclaimed, and Sam Rivera keeps their own Player.")).toBeInTheDocument();
  fireEvent.click(within(item).getByRole("button", { name: "Decline request" }));

  expect(await screen.findByRole("status")).toHaveTextContent("Declined. Sam R is Unclaimed again.");
  expect(sent).toEqual([{ url: "/api/admin/merge-requests/req-1", body: { decision: "decline" } }]);
});

it("asks plainly before declining a request whose Player wasn't claimed with an Invite", async () => {
  list = [request({ merge: { ...request().merge, inviteClaimed: false } })];
  render(<AdminMergeRequestsPage />);
  const item = await card();

  fireEvent.click(within(item).getByRole("button", { name: "Decline" }));
  expect(within(item).getByText("Decline? Both Players stay as they are.")).toBeInTheDocument();
});

it("goes back on Cancel without sending anything", async () => {
  render(<AdminMergeRequestsPage />);
  const item = await card();

  fireEvent.click(within(item).getByRole("button", { name: "Approve" }));
  fireEvent.click(within(item).getByRole("button", { name: "Cancel" }));

  expect(within(item).getByRole("button", { name: "Approve" })).toBeInTheDocument();
  expect(sent).toEqual([]);
});

it("shows why Approve was refused, and keeps the request", async () => {
  const why = "Sam Rivera and Sam R played in the same Match, so they can't be merged: one Player would be in that Match twice.";
  replies = [{ status: 409, body: { error: why } }];
  render(<AdminMergeRequestsPage />);
  const item = await card();

  fireEvent.click(within(item).getByRole("button", { name: "Approve" }));
  fireEvent.click(within(item).getByRole("button", { name: "Merge" }));

  expect(await within(item).findByRole("alert")).toHaveTextContent(why);
  expect(within(item).getByRole("button", { name: "Decline" })).toBeInTheDocument();
});

it("shows a Club merge request between two Unclaimed Players, with no Account on either side (#87)", async () => {
  const unclaimed = { account: null, guest: false, inviteClaimed: false, matchCount: 0, matches: [] };
  list = [
    request({
      reason: "Club merge: two Players with the same name, at least one of them Unclaimed, are now in this Club.",
      keep: { ...unclaimed, playerId: "p-sam", name: "Sam Rivera" },
      merge: { ...unclaimed, playerId: "p-sam-2", name: "Sam R" },
    }),
  ];
  render(<AdminMergeRequestsPage />);
  const item = await card();

  expect(within(item).getByText(/^Club merge:/)).toBeInTheDocument();
  expect(within(within(item).getByRole("group", { name: "Keeps" })).getByText("0 Matches · No Account")).toBeInTheDocument();
  expect(within(within(item).getByRole("group", { name: "Merges in" })).getByText("0 Matches · No Account")).toBeInTheDocument();
  fireEvent.click(within(item).getByRole("button", { name: "Decline" }));
  expect(within(item).getByText("Decline? Both Players stay as they are.")).toBeInTheDocument();
});
