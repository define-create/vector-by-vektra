/**
 * Home's Dispute notices (#141). Every name is made up.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { DisputeNotices } from "./DisputeNotices";
import type { DisputeToAccept, SettledDispute } from "@/lib/services/dispute-notices";

const refresh = jest.fn();
jest.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

const ASOF = "2026-12-18T21:00:00.000Z";
const toAccept: DisputeToAccept = {
  disputeId: "d1",
  matchId: "m1",
  title: "Lee Ortiz disputes a score",
  words: "They say Riley & Jo 7–11 Lee & Kit, not 11–7. Accept by midnight, or an Admin settles it.",
  accept: "Accept 7–11",
};
const settled: SettledDispute = {
  disputeId: "d2",
  title: "Lee Ortiz's Dispute is settled",
  words: "The Match stays as recorded.",
};

const show = (lists: { toAccept?: DisputeToAccept[]; settled?: SettledDispute[] }) =>
  render(<DisputeNotices toAccept={[]} settled={[]} asOf={ASOF} {...lists} />);
const calls = (url: string) =>
  jest.mocked(global.fetch).mock.calls.filter(([u]) => u === url).map(([, init]) => JSON.parse(init!.body as string));

let acceptReply: { status: number; body: object };
beforeEach(() => {
  refresh.mockClear();
  acceptReply = { status: 200, body: { outcome: "accepted", correctionId: "m9" } };
  global.fetch = jest.fn(async (url: string) =>
    url === "/api/disputes/mine"
      ? { ok: true, status: 200, json: async () => ({ ok: true }) }
      : { ok: acceptReply.status < 400, status: acceptReply.status, json: async () => acceptReply.body },
  ) as never;
});

it("shows nothing, and notes nothing as seen, without a Dispute", () => {
  expect(show({}).container).toBeEmptyDOMElement();
  expect(global.fetch).not.toHaveBeenCalled();
});

describe("a Dispute to accept", () => {
  it("is a Warning notice with who disputes, what they say, Accept with their score, and See the Match", () => {
    show({ toAccept: [toAccept] });
    expect(screen.getByLabelText("Warning")).toBeInTheDocument();
    expect(screen.getByText("Lee Ortiz disputes a score")).toBeInTheDocument();
    expect(screen.getByText(toAccept.words)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Accept 7–11" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "See the Match" })).toHaveAttribute("href", "/match/m1?from=home");
  });

  it("accepts it, then says so in a Done notice on Home and refreshes it", async () => {
    show({ toAccept: [toAccept] });
    fireEvent.click(screen.getByRole("button", { name: "Accept 7–11" }));
    await act(async () => {});
    expect(calls("/api/disputes/d1/accept")).toEqual([{ action: "accept", keep: false }]);
    expect(screen.getByRole("status")).toHaveTextContent("Accepted. The Match is corrected, and Ratings will update in a moment.");
    expect(refresh).toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("says why when it can't be accepted", async () => {
    acceptReply = { status: 409, body: { error: "too_late", message: "It's past midnight, so an Admin settles it." } };
    show({ toAccept: [toAccept] });
    fireEvent.click(screen.getByRole("button", { name: "Accept 7–11" }));
    await act(async () => {});
    expect(screen.getByRole("alert")).toHaveTextContent("It's past midnight, so an Admin settles it.");
    expect(refresh).not.toHaveBeenCalled();
  });
});

describe("a settled Dispute", () => {
  it("is a Done notice, noted as seen as it was read, and put away by its close button", async () => {
    show({ settled: [settled] });
    await act(async () => {});
    expect(screen.getByLabelText("Done")).toBeInTheDocument();
    expect(screen.getByText("Lee Ortiz's Dispute is settled")).toBeInTheDocument();
    expect(screen.getByText("The Match stays as recorded.")).toBeInTheDocument();
    expect(calls("/api/disputes/mine")).toEqual([{ action: "seen", asOf: ASOF }]);

    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByText("Lee Ortiz's Dispute is settled")).not.toBeInTheDocument();
  });

  it("stays when Home is refreshed, say after an Accept, though it's seen by then", async () => {
    const { rerender } = show({ settled: [settled] });
    await act(async () => {});
    rerender(<DisputeNotices toAccept={[]} settled={[]} asOf="2026-12-18T21:05:00.000Z" />);
    expect(screen.getByText("Lee Ortiz's Dispute is settled")).toBeInTheDocument();
  });
});
