/**
 * Vector's fields (#119, docs/design.md): a field, a box for longer words, a search field and a
 * picker. Each has its label above it, shows a green ring while typing, and a red ring with the
 * reason in words when there is a problem.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { Field, Picker, SearchField, TextArea } from "./Field";

const classesOf = (el: Element) => el.className.split(/\s+/);

/** The label is above the field: it comes first, in its own line. */
const labelBefore = (label: HTMLElement, field: HTMLElement) =>
  Boolean(label.compareDocumentPosition(field) & Node.DOCUMENT_POSITION_FOLLOWING);

const FIELDS = [
  { name: "a field", draw: (problem?: string) => render(<Field label="Email" problem={problem} />), get: () => screen.getByRole("textbox", { name: "Email" }) },
  { name: "a box for longer words", draw: (problem?: string) => render(<TextArea label="Email" problem={problem} />), get: () => screen.getByRole("textbox", { name: "Email" }) },
  { name: "a search field", draw: (problem?: string) => render(<SearchField label="Email" problem={problem} />), get: () => screen.getByRole("textbox", { name: "Email" }) },
  {
    name: "a picker",
    draw: (problem?: string) =>
      render(
        <Picker label="Email" problem={problem}>
          <option>Kit Moss</option>
        </Picker>,
      ),
    get: () => screen.getByRole("combobox", { name: "Email" }),
  },
];

describe.each(FIELDS)("$name", ({ draw, get }) => {
  it("has its label above it, 14px medium zinc-300, and the label names it", () => {
    draw();
    const label = screen.getByText("Email");
    expect(labelBefore(label, get())).toBe(true);
    expect(classesOf(label)).toEqual(expect.arrayContaining(["text-small", "font-medium", "text-sub"]));
  });

  it("is zinc-900 with a 1px zinc-700 edge, 12px corners and 16px words", () => {
    draw();
    expect(classesOf(get())).toEqual(
      expect.arrayContaining(["bg-card", "border", "border-line", "rounded-control", "text-base"]),
    );
  });

  it("shows a 2px emerald-500 ring while typing", () => {
    draw();
    expect(classesOf(get())).toEqual(expect.arrayContaining(["focus:ring-2", "focus:ring-action"]));
  });

  it("shows a problem as a 2px rose-400 ring, with the reason below it that screen readers read", () => {
    draw("Type a whole email");
    const field = get();
    expect(field).toHaveAttribute("aria-invalid", "true");
    expect(field).toHaveAccessibleDescription("Type a whole email");
    expect(classesOf(field)).toEqual(expect.arrayContaining(["ring-2", "ring-rose-400"]));
    const reason = screen.getByText("Type a whole email");
    expect(labelBefore(field, reason)).toBe(true);
    expect(classesOf(reason)).toEqual(expect.arrayContaining(["text-caption", "text-rose-400"]));
  });

  it("has no ring or reason when there is no problem", () => {
    draw();
    const field = get();
    expect(field).not.toHaveAttribute("aria-invalid");
    expect(field).not.toHaveAccessibleDescription();
    expect(classesOf(field)).not.toContain("ring-rose-400");
  });
});

describe("a field", () => {
  it("is 48px tall", () => {
    render(<Field label="Your name" />);
    expect(classesOf(screen.getByRole("textbox", { name: "Your name" }))).toContain("h-12");
  });

  it("passes on what is typed, and keeps its placeholder as a hint, not its name", () => {
    const typed = jest.fn();
    render(<Field label="Email" type="email" placeholder="kit@example.com" onChange={(e) => typed(e.target.value)} />);
    const field = screen.getByRole("textbox", { name: "Email" });
    expect(field).toHaveAttribute("type", "email");
    fireEvent.change(field, { target: { value: "kit@example.com" } });
    expect(typed).toHaveBeenCalledWith("kit@example.com");
  });

  it("can say more in its label, such as (optional)", () => {
    render(<Field label={<>Subject <span>(optional)</span></>} />);
    expect(screen.getByRole("textbox", { name: "Subject (optional)" })).toBeInTheDocument();
  });

  it("can have a help line below it, in Caption zinc-400, that screen readers read with it", () => {
    render(<Field label="Nickname" help="Other Players see it on Matches." />);
    const field = screen.getByRole("textbox", { name: "Nickname" });
    expect(field).toHaveAccessibleDescription("Other Players see it on Matches.");
    const help = screen.getByText("Other Players see it on Matches.");
    expect(labelBefore(field, help)).toBe(true);
    expect(classesOf(help)).toEqual(expect.arrayContaining(["text-caption", "text-meta"]));
  });

  it("shows a problem in place of its help line", () => {
    render(<Field label="Nickname" help="Other Players see it on Matches." problem="Type your nickname" />);
    expect(screen.queryByText("Other Players see it on Matches.")).toBeNull();
    expect(screen.getByRole("textbox", { name: "Nickname" })).toHaveAccessibleDescription("Type your nickname");
  });
});

describe("a search field", () => {
  it("has the search icon at its start", () => {
    render(<SearchField label="Your Partner" />);
    const field = screen.getByRole("textbox", { name: "Your Partner" });
    const icon = field.parentElement!.querySelector("svg")!;
    expect(icon).not.toBeNull();
    expect(Boolean(icon.compareDocumentPosition(field) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(true);
    expect(classesOf(field)).toContain("pl-11");
  });

  it("can keep its label for screen readers only, where the screen already shows what it's for", () => {
    render(<SearchField label="Team 1, Player 1" hideLabel />);
    expect(screen.getByRole("textbox", { name: "Team 1, Player 1" })).toBeInTheDocument();
    expect(classesOf(screen.getByText("Team 1, Player 1"))).toEqual(["sr-only"]);
  });
});

describe("a picker", () => {
  it("looks like a field, with a chevron at its end", () => {
    render(
      <Picker label="Partner">
        <option>Kit Moss</option>
      </Picker>,
    );
    const picker = screen.getByRole("combobox", { name: "Partner" });
    expect(classesOf(picker)).toEqual(expect.arrayContaining(["h-12", "appearance-none", "pr-11"]));
    const chevron = picker.parentElement!.querySelector("svg")!;
    expect(Boolean(picker.compareDocumentPosition(chevron) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(true);
  });
});
