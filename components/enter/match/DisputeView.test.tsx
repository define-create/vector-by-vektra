/**
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import React from "react";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import DisputeView, { type RecordedResult } from "./DisputeView";

const RECORDED: RecordedResult = {
  id: "m1",
  players: [
    { kind: "me", name: "Avery" },
    { kind: "player", id: "p2", name: "Blake" },
    { kind: "player", id: "p3", name: "Casey" },
    { kind: "player", id: "p4", name: "Drew" },
  ],
  scores: [11, 9],
  text: "Avery & Blake beat Casey & Drew 11–9",
  details: "Recorded by Gray today at 1:00 PM · Tuesday Ladder",
};

let reply: { status: number; body: object };
const posted = () => {
  const call = jest.mocked(global.fetch).mock.calls.find(([url]) => String(url).endsWith("/dispute"));
  return call && { url: call[0], body: JSON.parse(call[1]!.body as string) };
};

beforeEach(() => {
  reply = { status: 201, body: { ok: true } };
  global.fetch = jest.fn(async (url: RequestInfo | URL) => {
    const u = String(url);
    if (u.endsWith("/dispute")) return { ok: reply.status < 400, status: reply.status, json: async () => reply.body };
    if (u === "/api/players/recent") return { ok: true, json: async () => ({ players: [{ id: "p6", displayName: "Finn" }] }) };
    return { ok: true, json: async () => ({ players: [] }) };
  }) as never;
});

async function open(recorded = RECORDED) {
  render(
    <DisputeView recorded={recorded} me={{ playerId: "p1", name: "Avery" }} roster={[{ kind: "player", id: "p5", name: "Emery" }]} />,
  );
  await act(async () => {});
}

const tap = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
const team = (n: 1 | 2) => screen.getByTestId(`match-1-team-${n}`);

it("starts as a copy of the Match, with nothing to send yet", async () => {
  await open();

  expect(screen.getByText("Avery & Blake beat Casey & Drew 11–9")).toBeInTheDocument();
  expect(screen.getByText("Recorded by Gray today at 1:00 PM · Tuesday Ladder")).toBeInTheDocument();
  expect(team(1)).toHaveTextContent("Avery (you)&BlakeWON11");
  expect(team(2)).toHaveTextContent("Casey&DrewLOST9");
  expect(screen.getByRole("button", { name: "Change what’s wrong to send" })).toBeDisabled();
  expect(screen.queryByRole("button", { name: /^Drop/ })).not.toBeInTheDocument();
});

it("sends changed scores and a note, then says it's sent", async () => {
  await open();
  tap("Change the score of Avery & Blake");
  fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: /\b7\b/ }));
  expect(team(2)).toHaveAttribute("data-result", "won");
  fireEvent.change(screen.getByLabelText("Note (optional)"), { target: { value: "We lost" } });
  tap("Send Dispute");

  expect(await screen.findByText("Dispute sent")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Done" })).toHaveAttribute("href", "/command");
  expect(posted()).toEqual({
    url: "/api/matches/m1/dispute",
    body: {
      team1: [{ me: true }, { playerId: "p2" }],
      team2: [{ playerId: "p3" }, { playerId: "p4" }],
      score: { team1: 7, team2: 9 },
      note: "We lost",
    },
  });
});

it("swaps two Players to put the Teams right", async () => {
  await open();
  tap("Change Blake");
  fireEvent.click(within(screen.getByRole("region", { name: "Swap with" })).getByRole("button", { name: "Casey" }));

  expect(team(1)).toHaveTextContent("Avery (you)&Casey");
  expect(team(2)).toHaveTextContent("Blake&Drew");
  tap("Send Dispute");
  await screen.findByText("Dispute sent");
  expect(posted()!.body).toMatchObject({
    team1: [{ me: true }, { playerId: "p3" }],
    team2: [{ playerId: "p2" }, { playerId: "p4" }],
  });
});

it("replaces a Player from the Roster or recent Players, and can put them back", async () => {
  await open();
  tap("Change Drew");
  expect(within(screen.getByRole("region", { name: "On the Roster" })).getByRole("button", { name: "Emery" })).toBeInTheDocument();
  tap("Finn");
  expect(team(2)).toHaveTextContent("Casey&Finn");

  tap("Change Finn");
  tap("Drew");
  expect(team(2)).toHaveTextContent("Casey&Drew");
  expect(screen.getByRole("button", { name: "Change what’s wrong to send" })).toBeDisabled();
});

it("lets the Player take themselves out", async () => {
  await open();
  tap("Change Avery (you)");
  tap("Emery");
  tap("Send Dispute");
  await screen.findByText("Dispute sent");
  expect(posted()!.body.team1).toEqual([{ playerId: "p5" }, { playerId: "p2" }]);
});

it("can't send a tied score", async () => {
  await open();
  tap("Change the score of Avery & Blake");
  fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: /\b9\b/ }));
  expect(screen.getByText("Tied score 9–9")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Finish the result to send" })).toBeDisabled();
});

it("asks for one score when the Match had several Games", async () => {
  await open({ ...RECORDED, scores: [null, null], text: "Avery & Blake beat Casey & Drew 11–4, 9–11, 11–8" });
  expect(screen.getByText(/recorded with several Games: enter one score/)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Finish the result to send" })).toBeDisabled();
});

it("says why it was refused, and keeps the changes", async () => {
  reply = { status: 409, body: { error: "already_disputed", message: "This Match is already disputed." } };
  await open();
  tap("Change Blake");
  tap("Casey");
  tap("Send Dispute");
  expect(await screen.findByRole("alert")).toHaveTextContent("This Match is already disputed.");
  expect(team(1)).toHaveTextContent("Avery (you)&Casey");
  await waitFor(() => expect(screen.getByRole("button", { name: "Send Dispute" })).toBeEnabled());
});
