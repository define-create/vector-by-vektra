/**
 * The toast (#120, docs/design.md): small confirmations such as "Link copied", a 40px zinc-100
 * pill with zinc-900 words and a check. Screen readers announce it, and it goes away by itself.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { useToast } from "./Toast";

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

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

it("announces a confirmation in a 40px zinc-100 pill with zinc-900 words and a check", () => {
  render(<Page />);
  const live = screen.getByRole("status");
  expect(live).toBeEmptyDOMElement();

  fireEvent.click(screen.getByRole("button", { name: "Copy link" }));

  expect(live).toHaveTextContent("Link copied");
  const pill = screen.getByText("Link copied").closest("div")!;
  expect(classesOf(pill)).toEqual(expect.arrayContaining(["h-10", "rounded-full", "bg-zinc-100", "text-zinc-900"]));
  expect(pill.querySelector("svg")).not.toBeNull();
});

it("goes away by itself", () => {
  render(<Page />);
  fireEvent.click(screen.getByRole("button", { name: "Copy link" }));

  act(() => jest.advanceTimersByTime(3000));

  expect(screen.getByRole("status")).toBeEmptyDOMElement();
});

it("stays its full time when shown again before it goes", () => {
  render(<Page />);
  fireEvent.click(screen.getByRole("button", { name: "Copy link" }));
  act(() => jest.advanceTimersByTime(2000));
  fireEvent.click(screen.getByRole("button", { name: "Copy link" }));
  act(() => jest.advanceTimersByTime(2000));

  expect(screen.getByRole("status")).toHaveTextContent("Link copied");
});
