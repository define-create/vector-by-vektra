/**
 * The toast (#120, docs/design.md): small confirmations such as "Link copied", a 40px zinc-100
 * pill with zinc-900 words and a check. Screen readers announce it, and it goes away by itself.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { useToast } from "./Toast";
import { BottomSheet } from "./BottomSheet";

const classesOf = (el: Element) => el.className.split(/\s+/);

function Page() {
  const { toast, show } = useToast();
  return (
    <>
      <button type="button" onClick={() => show("Link copied")}>Copy link</button>
      {toast}
    </>
  );
}

/** Its words go into a spot that is already there, so screen readers read them. */
function copyAndWait(name = "Copy link") {
  fireEvent.click(screen.getByRole("button", { name }));
  const live = screen.getByRole("status");
  expect(live).toBeEmptyDOMElement();
  act(() => jest.advanceTimersByTime(100));
  return live;
}

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

it("announces a confirmation in a 40px zinc-100 pill with zinc-900 words and a check", () => {
  render(<Page />);

  const live = copyAndWait();

  expect(live).toHaveTextContent("Link copied");
  const pill = screen.getByText("Link copied").closest("div")!;
  expect(classesOf(pill)).toEqual(expect.arrayContaining(["h-10", "rounded-full", "bg-zinc-100", "text-zinc-900"]));
  expect(pill.querySelector("svg")).not.toBeNull();
});

it("goes away by itself", () => {
  render(<Page />);
  copyAndWait();

  act(() => jest.advanceTimersByTime(3000));

  expect(screen.getByRole("status")).toBeEmptyDOMElement();
});

it("is announced again, and stays its full time, when shown again before it goes", () => {
  render(<Page />);
  copyAndWait();
  act(() => jest.advanceTimersByTime(2000));

  const live = copyAndWait(); // empty for a moment, then the words again: heard a second time
  act(() => jest.advanceTimersByTime(2000));

  expect(live).toHaveTextContent("Link copied");
});

it("is announced inside an open sheet, where screen readers are while it's open", () => {
  function SheetPage() {
    const { toast, show } = useToast();
    return (
      <BottomSheet title="Invite Riley" onClose={() => {}}>
        <button type="button" onClick={() => show("Link copied")}>Copy link</button>
        {toast}
      </BottomSheet>
    );
  }
  render(<SheetPage />);

  const live = copyAndWait();

  expect(screen.getByRole("dialog", { name: "Invite Riley" })).toContainElement(live);
  expect(live).toHaveTextContent("Link copied");
});
