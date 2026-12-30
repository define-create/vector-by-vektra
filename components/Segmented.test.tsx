/**
 * The segmented control (#118, docs/design.md): how a page shows tabs inside itself. The track is
 * zinc-900 with 3px inside and 13px corners; each segment is 36px tall, with 10px corners and 14px
 * semibold words; the chosen one is zinc-700 with zinc-50 words, the others zinc-400.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import React, { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { Segmented } from "./Segmented";

const classesOf = (el: Element) => el.className.split(/\s+/);

const OPTIONS = [
  { value: "first", label: "First" },
  { value: "second", label: "Second" },
  { value: "third", label: "Third" },
] as const;
type Value = (typeof OPTIONS)[number]["value"];

/** A page with the control, keeping what was picked, as a screen does. */
function Page({ start = "first", onChange }: { start?: Value; onChange?: (v: Value) => void }) {
  const [value, setValue] = useState<Value>(start);
  return (
    <Segmented
      label="Things"
      options={OPTIONS}
      value={value}
      onChange={(v) => {
        setValue(v);
        onChange?.(v);
      }}
    >
      <p>Showing {value}</p>
    </Segmented>
  );
}

it("is a list of tabs to screen readers, named for its page, with the chosen tab marked", () => {
  render(<Page start="second" />);

  expect(screen.getByRole("tablist", { name: "Things" })).toBeInTheDocument();
  expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["First", "Second", "Third"]);
  expect(screen.getByRole("tab", { name: "Second" })).toHaveAttribute("aria-selected", "true");
  expect(screen.getByRole("tab", { name: "First" })).toHaveAttribute("aria-selected", "false");
});

it("shows the chosen tab's content, named by that tab", () => {
  render(<Page start="second" />);

  const panel = screen.getByRole("tabpanel", { name: "Second" });
  expect(panel).toHaveTextContent("Showing second");
  expect(screen.getByRole("tab", { name: "Second" })).toHaveAttribute("aria-controls", panel.id);
});

it("picks a tab when tapped", () => {
  const changed = jest.fn();
  render(<Page onChange={changed} />);

  fireEvent.click(screen.getByRole("tab", { name: "Third" }));

  expect(changed).toHaveBeenLastCalledWith("third");
  expect(screen.getByRole("tab", { name: "Third" })).toHaveAttribute("aria-selected", "true");
  expect(screen.getByRole("tabpanel")).toHaveTextContent("Showing third");
});

it("raises the chosen segment: zinc-700 with zinc-50 words, the others zinc-400", () => {
  render(<Page start="second" />);

  const chosen = classesOf(screen.getByRole("tab", { name: "Second" }));
  expect(chosen).toEqual(expect.arrayContaining(["bg-pressed", "text-ink"]));
  const other = classesOf(screen.getByRole("tab", { name: "First" }));
  expect(other).toContain("text-meta");
  expect(other).not.toContain("bg-pressed");
});

it("draws a zinc-900 track with 3px inside and 13px corners, and 36px segments with 10px corners and 14px semibold words", () => {
  render(<Page />);

  expect(classesOf(screen.getByRole("tablist"))).toEqual(expect.arrayContaining(["bg-card", "p-[3px]", "rounded-[13px]"]));
  for (const tab of screen.getAllByRole("tab")) {
    expect(classesOf(tab)).toEqual(expect.arrayContaining(["h-9", "rounded-[10px]", "text-small", "font-semibold", "flex-1"]));
  }
});

it("is still a 44px tap: each segment reaches 4px further above and below", () => {
  render(<Page />);

  for (const tab of screen.getAllByRole("tab")) {
    expect(classesOf(tab)).toEqual(expect.arrayContaining(["relative", "after:absolute", "after:inset-x-0", "after:-inset-y-1"]));
  }
});

describe("the keyboard", () => {
  const tab = (name: string) => screen.getByRole("tab", { name });

  it("reaches only the chosen tab with Tab, so the next Tab goes into the content", () => {
    render(<Page start="second" />);

    expect(tab("Second")).toHaveAttribute("tabindex", "0");
    expect(tab("First")).toHaveAttribute("tabindex", "-1");
    expect(tab("Third")).toHaveAttribute("tabindex", "-1");
  });

  it("moves to the next or the last tab with the arrow keys, and picks it", () => {
    render(<Page />);

    fireEvent.keyDown(tab("First"), { key: "ArrowRight" });
    expect(tab("Second")).toHaveFocus();
    expect(tab("Second")).toHaveAttribute("aria-selected", "true");

    fireEvent.keyDown(tab("Second"), { key: "ArrowLeft" });
    expect(tab("First")).toHaveFocus();
    expect(tab("First")).toHaveAttribute("aria-selected", "true");
  });

  it("goes round from one end to the other", () => {
    render(<Page />);

    fireEvent.keyDown(tab("First"), { key: "ArrowLeft" });
    expect(tab("Third")).toHaveFocus();
    expect(tab("Third")).toHaveAttribute("aria-selected", "true");

    fireEvent.keyDown(tab("Third"), { key: "ArrowRight" });
    expect(tab("First")).toHaveFocus();
  });

  it("leaves an arrow key held with Alt, Ctrl or Cmd to the browser, such as Alt+Left for Back", () => {
    render(<Page start="second" />);

    for (const held of [{ altKey: true }, { ctrlKey: true }, { metaKey: true }]) {
      const pressed = fireEvent.keyDown(tab("Second"), { key: "ArrowLeft", ...held });
      expect(pressed).toBe(true);
    }
    expect(tab("Second")).toHaveAttribute("aria-selected", "true");
  });

  it("goes to the first tab with Home and the last with End", () => {
    render(<Page start="second" />);

    fireEvent.keyDown(tab("Second"), { key: "End" });
    expect(tab("Third")).toHaveFocus();
    fireEvent.keyDown(tab("Third"), { key: "Home" });
    expect(tab("First")).toHaveFocus();
    expect(tab("First")).toHaveAttribute("aria-selected", "true");
  });
});
