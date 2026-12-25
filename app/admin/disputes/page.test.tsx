/**
 * Admin Open Disputes page (#48). Every name is made up.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import AdminDisputesPage, { type Dispute } from "./page";

const FOUR = [
  { id: "p1", name: "Avery" },
  { id: "p2", name: "Blake" },
  { id: "p3", name: "Casey" },
  { id: "p4", name: "Drew" },
];
const PROPOSED: Dispute["proposal"]["players"] = FOUR.map((p) => ({ ...p, isNew: false }));

const dispute = (over: Partial<Dispute> = {}): Dispute => ({
  id: "d1",
  raisedAt: "2026-12-18T20:00:00.000Z", // 3 pm in New York
  raisedBy: "Avery",
  proposed: "Casey & Drew beat Avery & Blake 11–9",
  note: "We lost",
  remindersSent: 0,
  match: {
    clubId: "founders-club",
    club: "Founders Club",
    event: "Tuesday Ladder",
    recordedAt: "2026-12-18T18:00:00.000Z",
    recordedBy: "Gray",
    result: "Avery & Blake beat Casey & Drew 11–9",
    players: FOUR,
  },
  proposal: { players: PROPOSED, scores: [9, 11] },
  ...over,
});

let list: Dispute[];
let replies: { status: number; body: object }[];
let sent: { url: string; body: object }[];

beforeEach(() => {
  jest.useFakeTimers({ now: new Date("2026-12-18T21:00:00Z"), doNotFake: ["nextTick", "setImmediate", "queueMicrotask"] });
  list = [dispute()];
  replies = [];
  sent = [];
  global.fetch = jest.fn(async (url: string, init?: RequestInit) => {
    const reply = (status: number, body: object) => ({ ok: status < 400, status, json: async () => body });
    if (url === "/api/admin/disputes") return reply(200, { disputes: list });
    if (init?.method === "POST") {
      sent.push({ url, body: JSON.parse(init.body as string) });
      const next = replies.shift() ?? { status: 200, body: { ok: true, outcome: "accepted", correctionId: "m2" } };
      if (next.status === 200) list = [];
      return reply(next.status, next.body);
    }
    if (url.startsWith("/api/events/roster")) {
      return reply(200, { players: [{ id: "p5", displayName: "Emery", you: true }] });
    }
    return reply(200, { players: [], othersPlayers: [{ id: "p6", displayName: "Finn" }] });
  }) as unknown as jest.Mock;
});
afterEach(() => jest.useRealTimers());

async function open() {
  render(<AdminDisputesPage />);
  await act(async () => {});
}
const tap = async (name: string | RegExp) => {
  fireEvent.click(screen.getByRole("button", { name }));
  await act(async () => {});
};
const team = (n: 1 | 2) => screen.getByTestId(`match-1-team-${n}`);

it("shows the Match, its Recorder, the proposal, the note and when it was raised", async () => {
  await open();
  const row = within(screen.getByRole("list", { name: "Open Disputes" })).getByRole("listitem");
  expect(row).toHaveTextContent("Raised by Avery today at 3:00 PM");
  expect(row).toHaveTextContent("Avery & Blake beat Casey & Drew 11–9By Gray today at 1:00 PM · Tuesday Ladder");
  expect(row).toHaveTextContent("Casey & Drew beat Avery & Blake 11–9");
  expect(row).toHaveTextContent("We lost");
});

it("says when there are none", async () => {
  list = [];
  await open();
  expect(screen.getByText("No open Disputes.")).toBeInTheDocument();
});

it("accepts the proposal as it stands, and takes it off the list", async () => {
  await open();
  await tap("Accept");
  expect(sent).toEqual([{ url: "/api/admin/disputes/d1/settle", body: { action: "accept" } }]);
  expect(screen.getByRole("status")).toHaveTextContent("Accepted. The Match is corrected");
  expect(screen.getByText("No open Disputes.")).toBeInTheDocument();
});

it("rejects it", async () => {
  replies = [{ status: 200, body: { ok: true, outcome: "rejected" } }];
  await open();
  await tap("Reject");
  expect(sent[0]!.body).toEqual({ action: "reject" });
  expect(screen.getByRole("status")).toHaveTextContent("Rejected. The Match stays as it was recorded.");
});

it("adjusts the proposal before accepting it", async () => {
  replies = [{ status: 200, body: { ok: true, outcome: "adjusted", correctionId: "m2" } }];
  await open();
  await tap("Adjust");
  expect(team(1)).toHaveTextContent("Avery&BlakeLOST9");
  expect(team(2)).toHaveTextContent("Casey&DrewWON11");

  await tap("Change Drew");
  const roster = within(screen.getByRole("region", { name: "On the Roster" }));
  expect(roster.getByRole("button", { name: "Emery" })).toBeInTheDocument();
  await tap("Finn");
  await tap("Accept this result");
  expect(sent[0]!.body).toEqual({
    action: "accept",
    result: {
      team1: [{ playerId: "p1" }, { playerId: "p2" }],
      team2: [{ playerId: "p3" }, { playerId: "p6" }],
      score: { team1: 9, team2: 11 },
    },
  });
  expect(screen.getByRole("status")).toHaveTextContent("Adjusted and accepted");
});

it("has a deleted Player's name put right first, and keeps a confirmed new name", async () => {
  const players = [
    PROPOSED[0]!,
    { id: null, name: "Harper", isNew: true },
    PROPOSED[2]!,
    { id: null, name: "Drew", isNew: false },
  ];
  list = [dispute({ proposal: { players, scores: [9, 11] } })];
  await open();
  await tap("Adjust");
  expect(team(1)).toHaveTextContent("Avery&Harpernew");
  expect(screen.getByText("“Drew” isn’t a Player here")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Accept this result" })).toBeDisabled();
});

it("can stop adjusting", async () => {
  await open();
  await tap("Adjust");
  await tap("Cancel");
  expect(screen.getByRole("button", { name: "Accept" })).toBeEnabled();
  expect(screen.queryByTestId("match-1-team-1")).not.toBeInTheDocument();
});

it("says when the right result is already recorded, and accepts it anyway", async () => {
  const existing = {
    id: "m9",
    matchDate: "2026-12-18T17:00:00.000Z",
    event: null,
    recordedBy: "Riley",
    recordedByYou: false,
  };
  replies = [{ status: 409, body: { error: "duplicate_match", message: "…", duplicates: [{ index: 0, existing }] } }];
  await open();
  await tap("Accept");
  expect(screen.getByRole("alert")).toHaveTextContent("Riley already recorded this Match today at 12:00 PM.");
  await tap("Accept anyway");
  expect(sent[1]!.body).toEqual({ action: "accept", keep: true });
  expect(screen.getByRole("status")).toBeInTheDocument();
});

it("says why it was refused, and keeps the Dispute", async () => {
  replies = [{ status: 422, body: { error: "needs_adjusting", message: "Adjust it first." } }];
  await open();
  await tap("Accept");
  expect(screen.getByRole("alert")).toHaveTextContent("Adjust it first.");
  expect(screen.getByRole("button", { name: "Accept" })).toBeEnabled();
});
