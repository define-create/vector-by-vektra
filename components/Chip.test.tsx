/**
 * A chip (#119, docs/design.md): a 36px pill for picking Players, or Badges. Picked, it turns
 * green, with a check.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { Chip } from "./Chip";

const classesOf = (el: Element) => el.className.split(/\s+/);

it("is a 36px pill, zinc-800 with zinc-200 words, and still a 44px tap", () => {
  render(<Chip>Kit Moss</Chip>);
  expect(classesOf(screen.getByRole("button", { name: "Kit Moss" }))).toEqual(
    expect.arrayContaining(["min-h-9", "rounded-full", "bg-raised", "text-zinc-200", "relative", "after:absolute", "after:-inset-y-1"]),
  );
});

it("when picked, is emerald-500 at 14% with emerald-400 words, a 1px emerald-500 edge and a check", () => {
  render(<Chip picked>Kit Moss</Chip>);
  const chip = screen.getByRole("button", { name: "Kit Moss" });
  expect(chip).toHaveAttribute("aria-pressed", "true");
  expect(classesOf(chip)).toEqual(expect.arrayContaining(["bg-action/14", "text-action-text", "ring-1", "ring-action"]));
  expect(classesOf(chip)).not.toContain("bg-raised");
  expect(chip.querySelector("svg")).not.toBeNull();
});

it("when not picked, says so to screen readers and has no check", () => {
  render(<Chip picked={false}>Kit Moss</Chip>);
  const chip = screen.getByRole("button", { name: "Kit Moss" });
  expect(chip).toHaveAttribute("aria-pressed", "false");
  expect(chip.querySelector("svg")).toBeNull();
});

it("is a plain button when it adds someone rather than picking them", () => {
  render(<Chip>Kit Moss</Chip>);
  expect(screen.getByRole("button", { name: "Kit Moss" })).not.toHaveAttribute("aria-pressed");
});

it("does what it's for when tapped, and nothing when disabled", () => {
  const tapped = jest.fn();
  const { rerender } = render(<Chip onClick={tapped}>Kit Moss</Chip>);
  fireEvent.click(screen.getByRole("button", { name: "Kit Moss" }));
  expect(tapped).toHaveBeenCalledTimes(1);
  rerender(<Chip onClick={tapped} disabled>Kit Moss</Chip>);
  fireEvent.click(screen.getByRole("button", { name: "Kit Moss" }));
  expect(tapped).toHaveBeenCalledTimes(1);
});
