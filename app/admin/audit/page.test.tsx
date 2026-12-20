/**
 * The Audit Log's loading state and pages (#50). Every name is made up.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import { act, fireEvent, render, screen } from "@testing-library/react";
import AdminAuditPage from "./page";

type Reply = { resolve: (body: object) => Promise<void>; reject: () => Promise<void> };
let asked: Record<string, Reply>;

beforeEach(() => {
  asked = {};
  global.fetch = jest.fn(
    (url: string) =>
      new Promise((resolve, reject) => {
        asked[url] = {
          resolve: (body) => act(async () => resolve({ ok: true, json: async () => body })),
          reject: () => act(async () => reject(new Error("offline"))),
        };
      }),
  ) as never;
});

const page = (n: number) => asked[`/api/admin/audit-events?page=${n}`]!;
const events = (actionType: string) => ({
  events: [
    {
      id: actionType,
      createdAt: "2026-12-18T19:00:00.000Z",
      actionType,
      entityType: "match",
      entityId: "abcdefghij",
      adminUserId: null,
      metadata: null,
      admin: null,
    },
  ],
  pagination: { total: 60 },
});

it("shows Loading until the events arrive", async () => {
  render(<AdminAuditPage />);
  expect(screen.getByText("Loading…")).toBeInTheDocument();
  await page(1).resolve(events("void_match"));
  expect(screen.queryByText("Loading…")).not.toBeInTheDocument();
  expect(screen.getByText("void_match")).toBeInTheDocument();
  expect(screen.getByText("60 events total")).toBeInTheDocument();
});

it("shows Loading again for the next page", async () => {
  render(<AdminAuditPage />);
  await page(1).resolve(events("void_match"));
  fireEvent.click(screen.getByRole("button", { name: "Next" }));
  expect(screen.getByText("Loading…")).toBeInTheDocument();
  expect(screen.queryByText("void_match")).not.toBeInTheDocument();
  await page(2).resolve(events("merge_players"));
  expect(screen.getByText("merge_players")).toBeInTheDocument();
  expect(screen.getByText("Page 2 of 2")).toBeInTheDocument();
});

it("stops loading when the events can't be fetched", async () => {
  render(<AdminAuditPage />);
  await page(1).reject();
  expect(screen.getByText("No audit events yet")).toBeInTheDocument();
});
