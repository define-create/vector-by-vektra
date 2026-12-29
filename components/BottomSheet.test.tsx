/**
 * The one sheet (#117, docs/design.md): it slides up from the bottom, with a grab handle, a
 * left-aligned title and a round close button, over a dimmed screen. Enter Match's sheet is the
 * same sheet in Enter Match's own colours.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { BottomSheet } from "./BottomSheet";
import EnterSheet from "./enter/match/Sheet";

const classesOf = (el: Element) => el.className.split(/\s+/);

/** The screen behind the sheet: what a tap outside it lands on. */
const dimmedScreen = () => screen.getByRole("dialog").previousElementSibling as HTMLElement;
const handle = () => screen.getByRole("dialog").querySelector(".h-1.w-10.rounded-full") as HTMLElement | null;

const SHEETS = [
  {
    name: "the shared sheet",
    open: (onClose = jest.fn()) => {
      render(<BottomSheet title="Share the Podium" onClose={onClose}><p>What goes in it</p></BottomSheet>);
      return onClose;
    },
  },
  {
    name: "Enter Match's sheet",
    open: (onClose = jest.fn()) => {
      render(<EnterSheet title="Share the Podium" onClose={onClose}><p>What goes in it</p></EnterSheet>);
      return onClose;
    },
  },
];

describe.each(SHEETS)("$name", ({ open }) => {
  it("has its title on the left, in the Headline style", () => {
    open();
    const title = screen.getByRole("heading", { name: "Share the Podium" });
    expect(classesOf(title)).toContain("text-headline");
    expect(classesOf(title).filter((c) => /^(uppercase|text-center|tracking-)/.test(c))).toEqual([]);
  });

  it("has a round 32px close button, with a 20px icon and a 44px tap, that closes it", () => {
    const onClose = open();
    const close = screen.getByRole("button", { name: "Close" });
    expect(classesOf(close)).toEqual(
      expect.arrayContaining(["h-8", "w-8", "rounded-full", "relative", "after:absolute", "after:-inset-1.5"]),
    );
    expect(close.querySelector("svg")).toHaveAttribute("width", "20");
    expect(close).not.toHaveTextContent(/\S/);
    fireEvent.click(close);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("has 24px top corners and a grab handle, over the screen dimmed to black at 55%", () => {
    open();
    expect(classesOf(screen.getByRole("dialog"))).toContain("rounded-t-sheet");
    expect(handle()).not.toBeNull();
    expect(classesOf(dimmedScreen())).toEqual(expect.arrayContaining(["fixed", "inset-0", "bg-black/55"]));
  });

  it("is a dialog that screen readers name by its title", () => {
    open();
    expect(screen.getByRole("dialog", { name: "Share the Podium" })).toHaveAttribute("aria-modal", "true");
  });

  it("closes from a tap on the dimmed screen", () => {
    const onClose = open();
    fireEvent.click(dimmedScreen());
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("closes from Escape", () => {
    const onClose = open();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("doesn't close from a tap inside it", () => {
    const onClose = open();
    fireEvent.click(screen.getByText("What goes in it"));
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe("colours", () => {
  it("draws the shared sheet in zinc-900, with a zinc-700 handle and a zinc-800 close button", () => {
    SHEETS[0].open();
    expect(classesOf(screen.getByRole("dialog"))).toContain("bg-card");
    expect(classesOf(handle()!)).toContain("bg-zinc-700");
    expect(classesOf(screen.getByRole("button", { name: "Close" }))).toContain("bg-raised");
  });

  it("draws Enter Match's sheet in Enter Match's own colours, light or dark", () => {
    SHEETS[1].open();
    expect(classesOf(screen.getByRole("dialog"))).toContain("bg-(--em-sheet)");
    expect(classesOf(handle()!).some((c) => c.includes("--em-"))).toBe(true);
    expect(classesOf(screen.getByRole("button", { name: "Close" })).some((c) => c.includes("--em-"))).toBe(true);
  });
});

describe("Enter Match's sheet", () => {
  it("names its round close button by the word it replaced, such as Cancel", () => {
    const onClose = jest.fn();
    render(<EnterSheet title="Who played?" closeLabel="Cancel" onClose={onClose}><p>Names</p></EnterSheet>);
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("has no close button when one of its own buttons already closes it", () => {
    render(<EnterSheet title="Roster" closeLabel={null} onClose={jest.fn()}><button type="button">Back</button></EnterSheet>);
    expect(screen.getAllByRole("button").map((b) => b.textContent)).toEqual(["Back"]);
  });
});
