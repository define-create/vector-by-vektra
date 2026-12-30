/**
 * Match Statistics while it loads (#50).
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { TrajectorySection, type TrajectoryData } from "./TrajectorySection";

jest.mock("./RatingChart", () => ({ __esModule: true, default: () => <div>chart</div> }));

const stats = (wins: number): TrajectoryData => ({
  ratingSeries: [],
  winRate: 0.5,
  record: { wins, losses: 2 },
  pointDifferential: 3,
});
let asked: Record<string, { resolve: (d: TrajectoryData) => Promise<void>; reject: () => Promise<void> }>;

beforeEach(() => {
  asked = {};
  global.fetch = jest.fn(
    (url: string) =>
      new Promise((resolve, reject) => {
        asked[url.split("=")[1]!] = {
          resolve: (d) => act(async () => resolve({ ok: true, json: async () => d })),
          reject: () => act(async () => reject(new Error("offline"))),
        };
      }),
  ) as never;
});
const tap = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

it("shows a grey shape for the chart while each time range loads, until its numbers arrive (#120)", async () => {
  render(<TrajectorySection />);
  expect(screen.getByRole("status", { name: "Loading your Ratings" })).toBeInTheDocument();
  await asked["10games"]!.resolve(stats(5));
  expect(screen.queryByRole("status", { name: "Loading your Ratings" })).not.toBeInTheDocument();
  expect(screen.getByText("5–2")).toBeInTheDocument();

  tap("7 Days");
  expect(screen.getByRole("status", { name: "Loading your Ratings" })).toBeInTheDocument();
  expect(screen.queryByText("5–2")).not.toBeInTheDocument();
  await asked["7days"]!.resolve(stats(1));
  expect(screen.getByText("1–2")).toBeInTheDocument();
});

it("stops loading when the numbers can't be fetched", async () => {
  render(<TrajectorySection />);
  await asked["10games"]!.reject();
  expect(screen.queryByRole("status", { name: "Loading your Ratings" })).not.toBeInTheDocument();
  expect(screen.getByText("chart")).toBeInTheDocument();
});

it("leaves out an answer for a time range that's no longer chosen", async () => {
  render(<TrajectorySection />);
  tap("7 Days");
  await asked["7days"]!.resolve(stats(1));
  await asked["10games"]!.resolve(stats(5));
  expect(screen.getByText("1–2")).toBeInTheDocument();
});

it("shows a preview without fetching", () => {
  render(<TrajectorySection previewOverride={stats(7)} />);
  expect(screen.getByText("7–2")).toBeInTheDocument();
  expect(global.fetch).not.toHaveBeenCalled();
});

it("labels a preview \"Example\" (#72)", () => {
  render(<TrajectorySection previewOverride={stats(7)} />);
  expect(screen.getByText("Example")).toBeInTheDocument();
});

it("doesn't label real numbers", async () => {
  render(<TrajectorySection />);
  await asked["10games"]!.resolve(stats(5));
  expect(screen.queryByText("Example")).not.toBeInTheDocument();
});
