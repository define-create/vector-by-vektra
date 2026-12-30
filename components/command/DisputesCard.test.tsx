/**
 * The Disputes card on the home screen (#49). Every name is made up.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import DisputesCard from "./DisputesCard";
import type { MyDisputes, MyOpenDispute, MySettledDispute } from "@/lib/services/my-disputes";

const refresh = jest.fn();
jest.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

const base = {
  id: "d1",
  raisedBy: "Avery",
  mine: false,
  raisedAt: "2026-12-18T19:00:00.000Z", // 2 pm in New York
  event: "Tuesday Ladder",
  recorded: "Avery & Blake beat Casey & Drew 11–9",
  proposed: "Casey & Drew beat Avery & Blake 11–9",
  note: null,
};
const open = (over: Partial<MyOpenDispute> = {}): MyOpenDispute => ({ ...base, recordedBy: null, canAccept: true, ...over });
const settled = (over: Partial<MySettledDispute> = {}): MySettledDispute => ({
  ...base,
  outcome: "accepted",
  settledAt: "2026-12-18T20:00:00.000Z",
  correction: "Casey & Drew beat Avery & Blake 11–9",
  removed: false,
  ...over,
});

const ASOF = "2026-12-18T21:00:00.000Z";
const card = (lists: Partial<MyDisputes>) => (
  <DisputesCard onMyMatches={[]} raisedByMe={[]} settled={[]} unseen={0} asOf={ASOF} {...lists} />
);
const header = () => screen.getByRole("button", { name: /^Disputes/ });
/** Shows the card, opened. */
const show = (lists: Partial<MyDisputes>) => {
  const view = render(card(lists));
  if (screen.queryByRole("button", { name: /^Disputes/ })) fireEvent.click(header());
  return view;
};
const list = (name: string) => screen.getByRole("list", { name });
const tap = async (name: string) => {
  fireEvent.click(screen.getByRole("button", { name }));
  await act(async () => {});
};
// Replies to accepting, in order. Opening and clearing the card always work.
let queue: { status: number; body: object }[];
const replies = (...all: { status: number; body: object }[]) => (queue = all);
const accepts = () => jest.mocked(global.fetch).mock.calls.filter(([url]) => url !== "/api/disputes/mine");
const cardCalls = () =>
  jest.mocked(global.fetch).mock.calls.filter(([url]) => url === "/api/disputes/mine").map(([, init]) => JSON.parse(init!.body as string));

beforeEach(() => {
  refresh.mockClear();
  queue = [];
  global.fetch = jest.fn(async (url: string) => {
    if (url === "/api/disputes/mine") return { ok: true, status: 200, json: async () => ({ ok: true }) };
    const { status, body } = queue.shift()!;
    return { ok: status < 400, status, json: async () => body };
  }) as never;
  jest.useFakeTimers({ now: new Date("2026-12-18T21:00:00Z"), doNotFake: ["nextTick", "setImmediate", "queueMicrotask"] });
});
afterEach(() => jest.useRealTimers());

it("is hidden when there's nothing in it", () => {
  expect(show({}).container).toBeEmptyDOMElement();
});

it("shows only the sections with something in them", () => {
  show({ raisedByMe: [open({ mine: true, canAccept: false })] });
  expect(screen.getAllByRole("list")).toHaveLength(1);
  expect(header()).toHaveTextContent("Disputes (1)");
  expect(list("Raised by you")).toBeInTheDocument();
});

it("shows a Dispute on a Match I recorded, with Accept while I can still fix it", () => {
  show({ onMyMatches: [open({ note: "We lost" }), open({ id: "d2", canAccept: false })] });
  const [first, second] = within(list("On Matches you recorded")).getAllByRole("listitem");
  expect(first).toHaveTextContent("Avery says it should be: Casey & Drew beat Avery & Blake 11–9");
  expect(first).toHaveTextContent("Recorded: Avery & Blake beat Casey & Drew 11–9");
  expect(first).toHaveTextContent("“We lost”");
  expect(first).toHaveTextContent("Raised today at 2:00 PM · Tuesday Ladder");
  expect(within(first!).getByRole("button", { name: "Accept" })).toBeEnabled();
  expect(second).toHaveTextContent("Recorded: Avery & Blake beat Casey & Drew 11–9");
  expect(second).toHaveTextContent("An Admin will settle it.");
  expect(within(second!).queryByRole("button")).not.toBeInTheDocument();
});

it("shows one I raised, without a way to settle it", () => {
  show({ raisedByMe: [open({ mine: true, canAccept: false, recordedBy: "Gray" })] });
  const row = within(list("Raised by you")).getByRole("listitem");
  expect(row).toHaveTextContent("You say it should be: Casey & Drew beat Avery & Blake 11–9");
  expect(row).toHaveTextContent("Recorded by Gray: Avery & Blake beat Casey & Drew 11–9");
  expect(row).toHaveTextContent("Waiting to be settled.");
  expect(within(row).queryByRole("button")).not.toBeInTheDocument();
});

it("shows how settled ones ended", () => {
  show({
    settled: [
      settled({ mine: true }),
      settled({ id: "d2", outcome: "adjusted", correction: "Casey & Drew beat Avery & Emery 11–8" }),
      settled({ id: "d3", outcome: "rejected", correction: null, mine: true }),
      settled({ id: "d4", outcome: "adjusted", correction: null, removed: true }),
      settled({ id: "d5", correction: null, recorded: "Casey & Drew beat Avery & Blake 11–9" }),
      settled({ id: "d6", outcome: "expired", correction: null }),
    ],
  });
  const rows = within(list("Settled in the last 7 days")).getAllByRole("listitem").map((li) => li.textContent);
  expect(rows[0]).toContain("The Match is now: Casey & Drew beat Avery & Blake 11–9Accepted");
  expect(rows[0]).toContain("Raised by you, settled today at 3:00 PM · Tuesday Ladder");
  expect(rows[1]).toContain("The Match is now: Casey & Drew beat Avery & Emery 11–8Adjusted");
  expect(rows[1]).toContain("Avery proposed: Casey & Drew beat Avery & Blake 11–9");
  expect(rows[2]).toContain("The Match stays as recorded: Avery & Blake beat Casey & Drew 11–9Rejected");
  expect(rows[2]).toContain("You proposed: Casey & Drew beat Avery & Blake 11–9");
  expect(rows[3]).toContain("An Admin removed the Match: Avery & Blake beat Casey & Drew 11–9");
  expect(rows[4]).toContain("The Match is now: Casey & Drew beat Avery & Blake 11–9Accepted");
  expect(rows[5]).toContain("Nobody settled it in time, so the Match stays as recorded: Avery & Blake beat Casey & Drew 11–9Expired");
  expect(rows[5]).toContain("Avery proposed: Casey & Drew beat Avery & Blake 11–9");
  expect(rows[5]).toContain("Raised by Avery, expired today at 3:00 PM · Tuesday Ladder");
});

it("accepts, says so, and refreshes the home screen", async () => {
  replies({ status: 200, body: { ok: true, outcome: "accepted", correctionId: "m2" } });
  show({ onMyMatches: [open()] });
  await tap("Accept");
  expect(accepts()[0]).toEqual(["/api/disputes/d1/accept", expect.objectContaining({ method: "POST" })]);
  expect(screen.getByRole("status")).toHaveTextContent("Accepted. The Match is corrected");
  expect(refresh).toHaveBeenCalledTimes(1);
});

it("warns when the right result is already recorded, and accepts it anyway", async () => {
  const existing = { id: "m9", matchDate: "2026-12-18T17:00:00.000Z", event: null, recordedBy: "Riley", recordedByYou: false };
  replies(
    { status: 409, body: { error: "duplicate_match", duplicates: [{ index: 0, existing }] } },
    { status: 200, body: { ok: true, outcome: "accepted", correctionId: "m2" } },
  );
  show({ onMyMatches: [open()] });
  await tap("Accept");
  expect(screen.getByRole("status")).toHaveTextContent("Recorded already?");
  expect(screen.getByRole("status")).toHaveTextContent("Riley already recorded this Match today at 12:00 PM.");
  expect(refresh).not.toHaveBeenCalled();
  await tap("Accept anyway");
  expect(JSON.parse(accepts()[1]![1]!.body as string).keep).toBe(true);
  expect(refresh).toHaveBeenCalledTimes(1);
});

it("says why it was refused", async () => {
  replies({ status: 403, body: { error: "window_closed", message: "An Admin will settle it." } });
  show({ onMyMatches: [open()] });
  await tap("Accept");
  expect(screen.getByRole("alert")).toHaveTextContent("An Admin will settle it.");
  expect(screen.getByRole("button", { name: "Accept" })).toBeEnabled();
  expect(refresh).not.toHaveBeenCalled();
});

describe("closed, with Show, Hide and Clear (#52)", () => {
  const two = { onMyMatches: [open()], settled: [settled({ id: "d2" })] };

  it("starts closed, with how many there are and how many are new", () => {
    render(card({ ...two, unseen: 1 }));
    expect(header()).toHaveTextContent("Disputes (2)1 newShow");
    expect(header()).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
  });

  it("opens, counts everything as seen, and hides again", async () => {
    render(card({ ...two, unseen: 1 }));
    fireEvent.click(header());
    await act(async () => {});
    expect(header()).toHaveTextContent("Disputes (2)Hide");
    expect(screen.getAllByRole("list")).toHaveLength(2);
    expect(cardCalls()).toEqual([{ action: "open" }]);
    expect(refresh).toHaveBeenCalledTimes(1);

    fireEvent.click(header());
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
    expect(header()).toHaveTextContent("Disputes (2)Show");
  });

  it("doesn't refresh the screen on opening when nothing was new", async () => {
    show(two);
    await act(async () => {});
    expect(cardCalls()).toEqual([{ action: "open" }]);
    expect(refresh).not.toHaveBeenCalled();
  });

  it("clears the card as it was read", async () => {
    const { container } = show(two);
    await tap("Clear");
    expect(container).toBeEmptyDOMElement();
    expect(cardCalls()).toEqual([{ action: "open" }, { action: "clear", asOf: ASOF }]);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("comes back with what changed after it was cleared", async () => {
    const { container, rerender } = show(two);
    await tap("Clear");
    rerender(card({ settled: [settled({ id: "d3" })], unseen: 1, asOf: "2026-12-18T22:00:00.000Z" }));
    expect(container).not.toBeEmptyDOMElement();
    expect(header()).toHaveTextContent("Disputes (1)1 newShow");
  });

  it("stays when clearing fails, and says so", async () => {
    show(two);
    jest.mocked(global.fetch).mockImplementationOnce((async () => ({ ok: false, status: 500, json: async () => ({}) })) as never);
    await tap("Clear");
    expect(screen.getByText("That didn't work. Try again.")).toBeInTheDocument();
    expect(screen.getAllByRole("list")).toHaveLength(2);
  });
});

