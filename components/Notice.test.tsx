/**
 * The notice (#120, docs/design.md): an icon, a title (15px semibold) and words (14px, zinc-300),
 * with 16px corners. Four kinds, never told apart by colour alone. It can end with up to two
 * actions, or have a round 32px close button instead; never an "OK" button.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { Notice } from "./Notice";
import { Button } from "./Button";

const classesOf = (el: Element) => el.className.split(/\s+/);

it("has a title and words", () => {
  render(<Notice kind="info" title="Riley's games joined Harbour Picklers">Its Matches and Players are here now.</Notice>);

  const notice = screen.getByRole("status");
  expect(notice).toHaveTextContent("Riley's games joined Harbour Picklers");
  expect(notice).toHaveTextContent("Its Matches and Players are here now.");
  expect(classesOf(screen.getByText("Riley's games joined Harbour Picklers"))).toEqual(
    expect.arrayContaining(["text-[15px]", "font-semibold", "text-ink"]),
  );
  expect(classesOf(screen.getByText("Its Matches and Players are here now."))).toEqual(expect.arrayContaining(["text-small", "text-sub"]));
});

it("is a zinc-900 card for information, and tinted at 12% with its own icon colour for the others", () => {
  const { rerender } = render(<Notice kind="info" title="Note">Words.</Notice>);
  expect(classesOf(screen.getByRole("status"))).toContain("card");

  const looks = [
    ["done", "bg-emerald-500/12", "text-emerald-400"],
    ["warning", "bg-amber-500/12", "text-amber-400"],
    ["error", "bg-rose-500/12", "text-rose-400"],
  ] as const;
  for (const [kind, fill, icon] of looks) {
    rerender(<Notice kind={kind} title="Note">Words.</Notice>);
    const notice = kind === "error" ? screen.getByRole("alert") : screen.getByRole("status");
    expect(classesOf(notice)).toEqual(expect.arrayContaining([fill, "rounded-card"]));
    expect(notice.querySelector("svg")!.getAttribute("class")).toContain(icon);
  }
});

it("never relies on colour alone: each kind has its own icon, which screen readers hear as the kind", () => {
  const names: string[] = [];
  const { rerender } = render(<Notice kind="info" title="Note" />);
  for (const kind of ["info", "done", "warning", "error"] as const) {
    rerender(<Notice kind={kind} title="Note" />);
    const icon = document.querySelector("svg")!;
    names.push(`${icon.getAttribute("aria-label")}:${icon.innerHTML}`);
  }
  expect(new Set(names).size).toBe(4);
  expect(names.map((n) => n.split(":")[0])).toEqual(["Information", "Done", "Warning", "Error"]);
});

it("is announced: an error at once, the others politely", () => {
  const { rerender } = render(<Notice kind="error" title="Couldn't leave the Club">Please try again.</Notice>);
  expect(screen.getByRole("alert")).toHaveTextContent("Couldn't leave the Club");

  rerender(<Notice kind="done" title="Accepted" />);
  expect(screen.getByRole("status")).toHaveTextContent("Accepted");
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

it("ends with up to two actions in a row: a Small button, then a quiet action", () => {
  const first = jest.fn();
  const second = jest.fn();
  render(
    <Notice
      kind="warning"
      title="Recorded already?"
      actions={[
        <Button key="keep" kind="secondary" small onClick={first}>Keep</Button>,
        <Button key="drop" kind="quiet" small onClick={second}>Drop</Button>,
      ]}
    >
      A Match with these four Players was saved 2 minutes ago.
    </Notice>,
  );

  fireEvent.click(screen.getByRole("button", { name: "Keep" }));
  fireEvent.click(screen.getByRole("button", { name: "Drop" }));
  expect(first).toHaveBeenCalled();
  expect(second).toHaveBeenCalled();
  expect(screen.getByRole("button", { name: "Keep" }).parentElement).toBe(screen.getByRole("button", { name: "Drop" }).parentElement);
  expect(screen.queryByRole("button", { name: /close/i })).not.toBeInTheDocument();
});

it("has a round 32px close button at its top right when there's nothing to do, and no OK", () => {
  const closed = jest.fn();
  render(<Notice kind="info" title="Riley's games joined Harbour Picklers" onClose={closed} />);

  const close = screen.getByRole("button", { name: "Close" });
  expect(classesOf(close)).toEqual(expect.arrayContaining(["h-8", "w-8", "rounded-full"]));
  expect(classesOf(close.parentElement!)).toEqual(expect.arrayContaining(["absolute", "top-2", "right-2"]));
  fireEvent.click(close);
  expect(closed).toHaveBeenCalled();
  expect(screen.queryByRole("button", { name: "OK" })).not.toBeInTheDocument();
});
