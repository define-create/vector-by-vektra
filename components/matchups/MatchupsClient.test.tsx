/**
 * Choosing Players for a projection (#50). Every name is made up.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import { act, fireEvent, render, screen } from "@testing-library/react";
import MatchupsClient from "./MatchupsClient";

jest.mock("./ProjectionCard", () => ({
  __esModule: true,
  default: ({ probability }: { probability: number }) => <div>projection {probability}</div>,
}));
jest.mock("./HistoryCard", () => ({ __esModule: true, default: () => null }));
jest.mock("./ShareButton", () => ({ __esModule: true, default: () => null }));

const names = ["Avery", "Blake", "Casey", "Drew", "Emery"];
const recent = names.map((n) => ({ id: n.toLowerCase(), displayName: n, rating: 1000, claimed: true, matchCount: 3 }));
const slot = (n: string) => ({ id: n.toLowerCase(), name: n, claimed: true });

type Reply = { ok: (probability: number) => Promise<void>; fail: (error: string) => Promise<void> };
let asked: Record<string, Reply>;

beforeEach(() => {
  asked = {};
  global.fetch = jest.fn(
    (url: string) =>
      new Promise((resolve) => {
        const ids = [...new URL(url, "http://x").searchParams.values()].join(" ");
        asked[ids] = {
          ok: (probability) =>
            act(async () => resolve({ ok: true, json: async () => ({ probability, history: [], players: {} }) })),
          fail: (error) => act(async () => resolve({ ok: false, status: 500, json: async () => ({ error }) })),
        };
      }),
  ) as never;
});

const show = (chosen: string[] = [], isAdmin = false) => {
  const [partner = null, opp1 = null, opp2 = null] = chosen.map(slot);
  return render(
    <MatchupsClient
      myPlayerId="me"
      recentOpponents={recent}
      initialPartner={partner}
      initialOpp1={opp1}
      initialOpp2={opp2}
      isAdmin={isAdmin}
    />,
  );
};
const tap = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const isOpen = () => screen.queryByText("Opponents") !== null;
const computing = () => screen.queryByText("Computing projection…");

it("closes the selector once everyone is chosen, and shows Computing until the projection arrives", async () => {
  show();
  expect(isOpen()).toBe(true);
  tap("Avery");
  tap("Blake");
  expect(isOpen()).toBe(true);
  expect(computing()).not.toBeInTheDocument();
  expect(global.fetch).not.toHaveBeenCalled();
  tap("Casey");
  expect(isOpen()).toBe(false);
  expect(screen.getByText("You / Avery vs Blake / Casey")).toBeInTheDocument();
  expect(computing()).toBeInTheDocument();
  await asked["me avery blake casey"]!.ok(0.6);
  expect(computing()).not.toBeInTheDocument();
  expect(screen.getByText("projection 0.6")).toBeInTheDocument();
});

it("starts closed when everyone is already chosen, and stays open once opened", async () => {
  show(["Avery", "Blake", "Casey"]);
  expect(isOpen()).toBe(false);
  await asked["me avery blake casey"]!.ok(0.6);
  fireEvent.click(screen.getByRole("button", { name: /Select Players/ }));
  expect(isOpen()).toBe(true);
  expect(screen.getByText("projection 0.6")).toBeInTheDocument();
  expect(global.fetch).toHaveBeenCalledTimes(1);
});

it("shows why a projection couldn't be loaded", async () => {
  show(["Avery", "Blake", "Casey"]);
  await asked["me avery blake casey"]!.fail("No data");
  expect(screen.getByText("Failed to load projection: No data")).toBeInTheDocument();
  expect(computing()).not.toBeInTheDocument();
});

it("computes again when the same Players are chosen again", async () => {
  show([], true);
  const choose = () => ["Avery", "Blake", "Casey"].forEach(tap);
  choose();
  await asked["me avery blake casey"]!.fail("No data");
  fireEvent.click(screen.getByRole("switch"));
  expect(screen.queryByText(/No data/)).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("switch"));
  choose();
  expect(computing()).toBeInTheDocument();
  expect(screen.queryByText(/No data/)).not.toBeInTheDocument();
  await asked["me avery blake casey"]!.ok(0.6);
  expect(screen.getByText("projection 0.6")).toBeInTheDocument();
});

it("clears everything when an Admin switches to any four Players", async () => {
  show(["Avery", "Blake", "Casey"], true);
  await asked["me avery blake casey"]!.ok(0.6);
  fireEvent.click(screen.getByRole("switch"));
  expect(screen.queryByText("projection 0.6")).not.toBeInTheDocument();
  expect(isOpen()).toBe(true);
  for (const name of ["Avery", "Blake", "Casey"]) tap(name);
  expect(isOpen()).toBe(true);
  tap("Drew");
  expect(isOpen()).toBe(false);
  expect(screen.getByText("Avery / Blake vs Casey / Drew")).toBeInTheDocument();
  await asked["avery blake casey drew"]!.ok(0.4);
  expect(screen.getByText("projection 0.4")).toBeInTheDocument();
});

it("doesn't stay on Computing when the Players are cleared before the answer", async () => {
  show(["Avery", "Blake", "Casey"], true);
  expect(computing()).toBeInTheDocument();
  fireEvent.click(screen.getByRole("switch"));
  await asked["me avery blake casey"]!.ok(0.6);
  expect(computing()).not.toBeInTheDocument();
  expect(screen.queryByText("projection 0.6")).not.toBeInTheDocument();
});
