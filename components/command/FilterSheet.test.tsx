/**
 * The filter sheet opens with the filter in use (#50). Every name is made up.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { FilterChip } from "./FilterChip";

const push = jest.fn();
jest.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

beforeEach(() => {
  push.mockClear();
  global.fetch = jest.fn(async () => ({ ok: true, json: async () => ({ tags: ["Tuesday Ladder", "Club Open"] }) })) as never;
});

const open = async () => {
  fireEvent.click(screen.getByRole("button", { name: /▼/ }));
  await act(async () => {});
};
const tap = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const dates = (container: HTMLElement) =>
  [...container.querySelectorAll<HTMLInputElement>("input[type=date]")].map((i) => i.value);

it("opens with the dates in use, not the ones left unapplied", async () => {
  const { container } = render(<FilterChip filter={{ from: new Date(2026, 11, 1), to: new Date(2026, 11, 7) }} />);
  await open();
  expect(dates(container)).toEqual(["2026-12-01", "2026-12-07"]);

  fireEvent.change(container.querySelector("input[type=date]")!, { target: { value: "2026-11-15" } });
  expect(dates(container)).toEqual(["2026-11-15", "2026-12-07"]);
  fireEvent.click(container.querySelector(".fixed.inset-0")!);
  expect(dates(container)).toEqual([]);

  await open();
  expect(dates(container)).toEqual(["2026-12-01", "2026-12-07"]);
});

it("opens on the Event in use, and fetches the Events once", async () => {
  const { rerender, container } = render(<FilterChip filter={undefined} />);
  await open();
  tap("Event Tag");
  tap("Club Open");
  tap("Apply");
  expect(push).toHaveBeenCalledWith("/command?tag=Club+Open");

  rerender(<FilterChip filter={{ tag: "Club Open" }} />);
  await open();
  expect(dates(container)).toEqual([]);
  expect(screen.queryByText("Loading…")).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Club Open" })).toHaveClass("bg-zinc-600");
  expect(screen.getByRole("button", { name: "Tuesday Ladder" })).not.toHaveClass("bg-zinc-600");
  expect(global.fetch).toHaveBeenCalledTimes(1);
});
