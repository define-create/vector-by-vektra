/**
 * Admin Scorekeepers page (#40): finding an Account, giving and removing the
 * permission, and each Scorekeeper's recent Match count. Every name is made up.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import { fireEvent, render, screen, within } from "@testing-library/react";
import AdminScorekeepersPage from "./page";

const scorekeeper = (id: string, displayName: string, recentMatches: number) => ({
  id,
  displayName,
  handle: displayName.toLowerCase(),
  since: "2026-12-19T02:00:00.000Z", // still Dec 18 in New York
  grantedBy: "Alex",
  recentMatches,
});
const account = (id: string, displayName: string, more: object = {}) => ({
  id,
  displayName,
  handle: displayName.toLowerCase(),
  email: `${id}@example.test`,
  isAdmin: false,
  canRecordForOthers: false,
  ...more,
});

let list: ReturnType<typeof scorekeeper>[];
let refuse: string | null;

beforeEach(() => {
  list = [scorekeeper("u-casey", "Casey", 12), scorekeeper("u-riley", "Riley", 1)];
  refuse = null;
  const reply = (status: number, body: unknown) => ({ ok: status < 400, status, json: async () => body });
  global.fetch = jest.fn(async (url: string, init?: RequestInit) => {
    if (url.startsWith("/api/admin/users")) {
      return reply(200, {
        users: [
          account("u-drew", "Drew"),
          account("u-casey", "Casey", { canRecordForOthers: true }),
          account("u-alex", "Alex", { canRecordForOthers: true, isAdmin: true }),
        ],
      });
    }
    if (refuse) return reply(409, { error: refuse });
    if (init?.method === "POST") list = [...list, scorekeeper(JSON.parse(init.body as string).userId, "Drew", 0)];
    if (init?.method === "DELETE") list = list.filter((s) => !url.endsWith(`userId=${s.id}`));
    return reply(200, { scorekeepers: list });
  }) as unknown as jest.Mock;
});

const rows = () =>
  within(screen.getByRole("list", { name: "Scorekeepers" }))
    .getAllByRole("listitem")
    .map((li) => li.textContent);

const search = () => fireEvent.change(screen.getByLabelText("Add a Scorekeeper"), { target: { value: "e" } });

it("lists each Scorekeeper with their Matches of the last 30 days, and who added them when", async () => {
  render(<AdminScorekeepersPage />);
  await screen.findByText("Casey");
  expect(rows()).toEqual([
    "Casey @casey12 Matches in the last 30 daysSince Dec 18, 2026, added by AlexRemove",
    "Riley @riley1 Match in the last 30 daysSince Dec 18, 2026, added by AlexRemove",
  ]);
});

it("gives the permission to an Account found by search, but not to one that has it", async () => {
  render(<AdminScorekeepersPage />);
  search();
  const add = await screen.findByRole("button", { name: "Make Drew a Scorekeeper" });
  expect(screen.getAllByRole("button", { name: /^Make/ })).toHaveLength(1);
  expect(screen.getByText("Admin")).toBeInTheDocument();
  expect(screen.getByText("Scorekeeper")).toBeInTheDocument();

  fireEvent.click(add);
  await screen.findByRole("button", { name: "Remove Drew" });
  expect(screen.getByLabelText("Add a Scorekeeper")).toHaveValue("");
});

it("removes the permission", async () => {
  render(<AdminScorekeepersPage />);
  fireEvent.click(await screen.findByRole("button", { name: "Remove Casey" }));
  await screen.findByRole("button", { name: "Remove Riley" });
  expect(await screen.findByText("Riley")).toBeInTheDocument();
  expect(screen.queryByText("Casey")).not.toBeInTheDocument();
});

it("says why a change was refused, and keeps the list", async () => {
  render(<AdminScorekeepersPage />);
  await screen.findByText("Casey");
  search();
  const add = await screen.findByRole("button", { name: "Make Drew a Scorekeeper" });
  refuse = "Admins can already record any Match.";
  fireEvent.click(add);
  expect(await screen.findByRole("alert")).toHaveTextContent("Admins can already record any Match.");
  expect(rows()).toHaveLength(2);
});
