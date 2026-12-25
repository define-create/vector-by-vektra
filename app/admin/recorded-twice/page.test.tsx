/**
 * Admin "Recorded twice?" page (#87): pairs of Matches that may be one Match
 * recorded twice; Void one copy after asking, or keep both. Every name is made up.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import { fireEvent, render, screen, within } from "@testing-library/react";
import AdminRecordedTwicePage, { type RecordedTwiceRow } from "./page";

const PAIR: RecordedTwiceRow = {
  id: "rt-1",
  copies: [
    { id: "m-a", matchDate: "2026-12-05T23:00:00.000Z", result: "Alex & Kit beat Lee & Mo 11–7", recordedBy: "Alex", recordedAt: "2026-12-05T23:10:00.000Z" },
    { id: "m-b", matchDate: "2026-12-05T23:00:00.000Z", result: "Alex & Kit beat Lee & Mo 11–7", recordedBy: "Mo", recordedAt: "2026-12-06T01:00:00.000Z" },
  ],
};

let list: RecordedTwiceRow[];
let sent: { url: string; body: object }[];

beforeEach(() => {
  jest.useFakeTimers({ now: new Date("2026-12-21T15:00:00Z"), doNotFake: ["nextTick", "setImmediate", "queueMicrotask"] });
  list = [PAIR];
  sent = [];
  global.fetch = jest.fn(async (url: string, init?: RequestInit) => {
    const reply = (status: number, body: object) => ({ ok: status < 400, status, json: async () => body });
    if (init?.method === "POST") {
      sent.push({ url, body: JSON.parse(init.body as string) });
      list = [];
      return reply(200, { ok: true });
    }
    return reply(200, { pairs: list });
  }) as unknown as jest.Mock;
});
afterEach(() => jest.useRealTimers());

it("lists both copies with who recorded each", async () => {
  render(<AdminRecordedTwicePage />);
  const item = await screen.findByRole("listitem", { name: "Alex & Kit beat Lee & Mo 11–7" });
  expect(within(within(item).getByRole("group", { name: "Copy 1" })).getByText(/Recorded by Alex/)).toBeInTheDocument();
  expect(within(within(item).getByRole("group", { name: "Copy 2" })).getByText(/Recorded by Mo/)).toBeInTheDocument();
});

it("Voids one copy with the usual Void, after asking", async () => {
  render(<AdminRecordedTwicePage />);
  const item = await screen.findByRole("listitem", { name: "Alex & Kit beat Lee & Mo 11–7" });
  fireEvent.click(within(within(item).getByRole("group", { name: "Copy 2" })).getByRole("button", { name: "Void this copy" }));

  expect(within(item).getByText(/Void the copy recorded by Mo\? It stops counting/)).toBeInTheDocument();
  expect(sent).toEqual([]);
  fireEvent.click(within(item).getByRole("button", { name: "Void Match" }));

  expect(await screen.findByRole("status")).toHaveTextContent("Voided. The other copy stays.");
  expect(sent).toEqual([{ url: "/api/admin/matches/m-b/void", body: {} }]);
  expect(await screen.findByText("No Matches look recorded twice.")).toBeInTheDocument();
});

it("keeps both, which takes the pair off the list", async () => {
  render(<AdminRecordedTwicePage />);
  fireEvent.click(await screen.findByRole("button", { name: "Keep both" }));
  expect(await screen.findByRole("status")).toHaveTextContent("Kept both. They won’t be listed again.");
  expect(sent).toEqual([{ url: "/api/admin/recorded-twice/rt-1", body: { action: "keep" } }]);
});

it("says when nothing looks recorded twice", async () => {
  list = [];
  render(<AdminRecordedTwicePage />);
  expect(await screen.findByText("No Matches look recorded twice.")).toBeInTheDocument();
});
