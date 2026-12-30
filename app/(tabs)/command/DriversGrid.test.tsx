/**
 * Home's Key Drivers (#139): one card with three columns, Win Rate, Form and Stability, each with
 * its value and its change, and one ⓘ for the three. Every name is made up.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import { fireEvent, render, screen, within } from "@testing-library/react";

jest.mock("next/cache", () => ({ unstable_cache: (fn: unknown) => fn }));
jest.mock("@/lib/db", () => ({ prisma: {} }));

import { DriversGridView } from "./DriversGrid";
import { buildDemoCommandData } from "@/lib/services/demo-command-data";
import type { CommandData } from "@/lib/services/command";

const data: CommandData = {
  ...buildDemoCommandData("Sam Rivera"),
  winPct: 0.64,
  compoundingIndex: 24,
  driftScore: 0.4,
  driverDeltas: { winRateDelta: 0.04, ciDelta: null, driftDelta: -0.1 },
};

/** The column for a Key Driver, found by its name. */
function column(name: string): HTMLElement {
  return screen.getByText(name).parentElement!;
}

it("is one card with a column each for Win Rate, Form and Stability", () => {
  render(<DriversGridView data={data} />);
  const section = screen.getByRole("region", { name: "Key Drivers" });
  expect(section.querySelectorAll(".card")).toHaveLength(1);
  expect(within(column("Win Rate")).getByText("64%")).toBeInTheDocument();
  expect(within(column("Form")).getByText("Strong")).toBeInTheDocument();
  expect(within(column("Stability")).getByText("+0.4")).toBeInTheDocument();
});

it("shows each change below its value, in the win or loss colour", () => {
  render(<DriversGridView data={data} />);
  expect(within(column("Win Rate")).getByText("↑ 4.0%")).toHaveClass("text-win");
  expect(within(column("Stability")).getByText("↓ 0.1")).toHaveClass("text-loss");
  // No change worked out yet: a dash in the quiet colour, which screen readers hear as "No change".
  expect(within(column("Form")).getByText("─")).toHaveAttribute("aria-hidden", "true");
  expect(within(column("Form")).getByText("No change").parentElement).toHaveClass("text-meta");
});

it("has no sparklines and no second number for Form", () => {
  const { container } = render(<DriversGridView data={data} />);
  expect(container.querySelector("svg")).toBeNull();
  expect(screen.queryByText("+24.0")).toBeNull();
});

it("has one ⓘ beside its label, which explains all three in a sheet", () => {
  render(<DriversGridView data={data} />);
  const buttons = screen.getAllByRole("button");
  expect(buttons).toHaveLength(1);
  expect(buttons[0]).toHaveAccessibleName("About Key Drivers");
  fireEvent.click(buttons[0]!);
  const sheet = screen.getByRole("dialog", { name: "About Key Drivers" });
  expect(within(sheet).getByText("The share of your Matches you won. Over 50% means you win more than you lose.")).toBeInTheDocument();
  expect(within(sheet).getByText("Whether your recent results build on each other. Strong, Steady or Fading.")).toBeInTheDocument();
  expect(within(sheet).getByText("How far your results run ahead of what your Rating expects. Above 0, your Rating is likely to rise.")).toBeInTheDocument();
});
