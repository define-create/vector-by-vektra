/**
 * Admin roles page (#40, #77): an Admin of the Club finds an Account and makes
 * it an Admin or a Scorekeeper there, removes either role, and sees each
 * Scorekeeper's recent Match count. Every name is made up.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import AdminRolesPage from "./page";

const holder = (id: string, displayName: string, more: object = {}) => ({
  id,
  displayName,
  handle: displayName.toLowerCase(),
  since: "2026-12-19T02:00:00.000Z", // still Dec 18 in New York
  grantedBy: "Alex",
  ...more,
});
const account = (id: string, displayName: string, more: object = {}) => ({
  id,
  displayName,
  handle: displayName.toLowerCase(),
  email: `${id}@example.test`,
  isGuest: false,
  isAdmin: false,
  isScorekeeper: false,
  ...more,
});

let lists: { admins: ReturnType<typeof holder>[]; scorekeepers: ReturnType<typeof holder>[] };
let refuse: string | null;
let sent: { method: string; url: string; body?: unknown }[];

beforeEach(() => {
  lists = {
    admins: [holder("u-alex", "Alex", { grantedBy: null })],
    scorekeepers: [holder("u-casey", "Casey", { recentMatches: 12 }), holder("u-riley", "Riley", { recentMatches: 1 })],
  };
  refuse = null;
  sent = [];
  const reply = (status: number, body: unknown) => ({ ok: status < 400, status, json: async () => body });
  global.fetch = jest.fn(async (url: string, init?: RequestInit) => {
    if (url.startsWith("/api/admin/users")) {
      return reply(200, {
        users: [
          account("u-drew", "Drew"),
          account("u-casey", "Casey", { isScorekeeper: true }),
          account("u-alex", "Alex", { isAdmin: true }),
          account("u-sam", "Sam", { email: null, isGuest: true }),
        ],
      });
    }
    if (init?.method) sent.push({ method: init.method, url, body: init.body && JSON.parse(init.body as string) });
    if (refuse) return reply(409, { error: refuse });
    if (init?.method === "POST") {
      const { userId, role } = JSON.parse(init.body as string);
      if (role === "admin") lists.admins = [...lists.admins, holder(userId, "Drew")];
      else lists.scorekeepers = [...lists.scorekeepers, holder(userId, "Drew", { recentMatches: 0 })];
    }
    if (init?.method === "DELETE") {
      const params = new URL(url, "http://localhost").searchParams;
      const key = params.get("role") === "admin" ? "admins" : "scorekeepers";
      lists[key] = lists[key].filter((h) => h.id !== params.get("userId"));
    }
    return reply(200, lists);
  }) as unknown as jest.Mock;
});

const rows = (name: string) =>
  within(screen.getByRole("list", { name }))
    .getAllByRole("listitem")
    .map((li) => li.textContent);

const search = () => fireEvent.change(screen.getByLabelText("Add an Admin or Scorekeeper"), { target: { value: "e" } });

it("lists the Club's Admins, and each Scorekeeper with their Matches of the last 30 days, and who added them when", async () => {
  render(<AdminRolesPage />);
  await screen.findByText("Casey");
  expect(rows("Admins")).toEqual(["Alex @alexSince Dec 18, 2026Remove"]);
  expect(rows("Scorekeepers")).toEqual([
    "Casey @casey12 Matches in the last 30 daysSince Dec 18, 2026, added by AlexRemove",
    "Riley @riley1 Match in the last 30 daysSince Dec 18, 2026, added by AlexRemove",
  ]);
});

it("makes an Account found by search an Admin, offering only the roles it doesn't hold", async () => {
  render(<AdminRolesPage />);
  search();
  const makeAdmin = await screen.findByRole("button", { name: "Make Drew an Admin" });
  expect(screen.getByRole("button", { name: "Make Drew a Scorekeeper" })).toBeInTheDocument();
  // Casey can still be made an Admin; Alex, an Admin, needs neither.
  expect(screen.getAllByRole("button", { name: /^Make/ }).map((b) => b.getAttribute("aria-label"))).toEqual([
    "Make Drew an Admin",
    "Make Drew a Scorekeeper",
    "Make Casey an Admin",
  ]);

  fireEvent.click(makeAdmin);
  await screen.findByRole("button", { name: "Remove Drew as Admin" });
  expect(sent).toEqual([{ method: "POST", url: "/api/admin/roles", body: { userId: "u-drew", role: "admin" } }]);
  expect(screen.getByLabelText("Add an Admin or Scorekeeper")).toHaveValue("");
});

it("offers a Guest no role, and says it needs an email first", async () => {
  render(<AdminRolesPage />);
  search();
  const sam = (await screen.findByText("Sam")).closest("li")!;
  expect(within(sam).queryByRole("button")).not.toBeInTheDocument();
  expect(sam).toHaveTextContent("A Guest needs to add an email first");
});

it("makes an Account a Scorekeeper", async () => {
  render(<AdminRolesPage />);
  search();
  fireEvent.click(await screen.findByRole("button", { name: "Make Drew a Scorekeeper" }));
  await screen.findByRole("button", { name: "Remove Drew as Scorekeeper" });
  expect(sent[0]!.body).toEqual({ userId: "u-drew", role: "scorekeeper" });
});

it("removes a role", async () => {
  render(<AdminRolesPage />);
  fireEvent.click(await screen.findByRole("button", { name: "Remove Casey as Scorekeeper" }));
  await waitFor(() => expect(screen.queryByText("Casey")).not.toBeInTheDocument());
  expect(screen.getByText("Riley")).toBeInTheDocument();
  expect(sent).toEqual([{ method: "DELETE", url: "/api/admin/roles?userId=u-casey&role=scorekeeper", body: undefined }]);
});

it("says why a change was refused, such as removing the last Admin, and keeps the lists", async () => {
  render(<AdminRolesPage />);
  refuse = "The Club always needs an Admin. Make someone else an Admin first.";
  fireEvent.click(await screen.findByRole("button", { name: "Remove Alex as Admin" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("The Club always needs an Admin. Make someone else an Admin first.");
  expect(rows("Admins")).toHaveLength(1);
});
