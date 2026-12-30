/**
 * The notice (#120, docs/design.md): an icon, a title (15px semibold) and words (14px, zinc-300),
 * with 16px corners. Four kinds, never told apart by colour alone. It can end with up to two
 * actions, or have a round 32px close button instead; never an "OK" button. A notice about a
 * lasting state stays.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { Notice } from "./Notice";
import { Button } from "./Button";

const classesOf = (el: Element) => el.className.split(/\s+/);

const noticeOf = (title: string) => screen.getByText(title).closest(".relative")!;

it("has a title and words", () => {
  render(<Notice kind="info" title="Riley's games joined Harbour Picklers" stays>Its Matches and Players are here now.</Notice>);

  const notice = noticeOf("Riley's games joined Harbour Picklers");
  expect(notice).toHaveTextContent("Riley's games joined Harbour Picklers");
  expect(notice).toHaveTextContent("Its Matches and Players are here now.");
  expect(classesOf(screen.getByText("Riley's games joined Harbour Picklers"))).toEqual(
    expect.arrayContaining(["text-[15px]", "font-semibold", "text-ink"]),
  );
  expect(classesOf(screen.getByText("Its Matches and Players are here now."))).toEqual(expect.arrayContaining(["text-small", "text-sub"]));
});

it("is a zinc-900 card for information, and tinted at 12% with its own icon colour for the others", () => {
  const { rerender } = render(<Notice kind="info" title="Note" stays>Words.</Notice>);
  expect(classesOf(noticeOf("Note"))).toContain("card");

  const looks = [
    ["done", "bg-emerald-500/12", "text-emerald-400"],
    ["warning", "bg-amber-500/12", "text-amber-400"],
    ["error", "bg-rose-500/12", "text-rose-400"],
  ] as const;
  for (const [kind, fill, icon] of looks) {
    rerender(<Notice kind={kind} title="Note" stays>Words.</Notice>);
    const notice = noticeOf("Note");
    expect(classesOf(notice)).toEqual(expect.arrayContaining([fill, "rounded-card"]));
    expect(notice.querySelector("svg")!.getAttribute("class")).toContain(icon);
  }
});

it("never relies on colour alone: the style board's icons, which screen readers hear as the kind", () => {
  const icons: { name: string | null; drawing: string }[] = [];
  const { rerender } = render(<Notice kind="info" title="Note" stays />);
  for (const kind of ["info", "done", "warning", "error"] as const) {
    rerender(<Notice kind={kind} title="Note" stays />);
    const icon = document.querySelector("svg")!;
    icons.push({ name: icon.getAttribute("aria-label"), drawing: icon.innerHTML });
  }
  expect(icons.map((i) => i.name)).toEqual(["Information", "Done", "Warning", "Error"]);
  const [info, done, warning, error] = icons.map((i) => i.drawing);
  expect(new Set([info, done, warning]).size).toBe(3); // an i, a check and a triangle
  expect(error).toBe(warning); // the board's triangle, told apart by its name and its title
});

it("is announced: an error at once, a Done notice politely, and others only in reply to the Player", () => {
  const { rerender } = render(<Notice kind="error" title="Couldn't leave the Club" stays>Please try again.</Notice>);
  expect(screen.getByRole("alert")).toHaveTextContent("Couldn't leave the Club");

  rerender(<Notice kind="done" title="Accepted" stays />);
  expect(screen.getByRole("status")).toHaveTextContent("Accepted");
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();

  rerender(<Notice kind="warning" title="Disputed" stays />);
  expect(screen.queryByRole("status")).not.toBeInTheDocument();

  rerender(<Notice kind="warning" title="Recorded already?" announce stays />);
  expect(screen.getByRole("status")).toHaveTextContent("Recorded already?");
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
