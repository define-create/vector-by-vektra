/**
 * The top bar (#126, #135, docs/design.md): 56px, the wordmark centred on a signed-out page, or
 * the page's title on a page opened from a tab, and Back on the left only where there's a step to
 * go back to. No gear, Club or Profile.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { TopBar } from "./TopBar";

const classesOf = (el: Element) => el.className.split(/\s+/);

it("is 56px tall with the wordmark, and has no Back, gear or Profile without a step to go back to", () => {
  const { container } = render(<TopBar />);
  const bar = container.firstElementChild!;
  expect(classesOf(bar)).toContain("h-14");
  const centre = screen.getByText("Vector").closest("div")!;
  expect(classesOf(centre)).toEqual(expect.arrayContaining(["absolute", "inset-0", "justify-center"]));
  expect(screen.queryByRole("link")).toBeNull();
  expect(screen.queryByRole("button")).toBeNull();
});

it("can have Back on the left that opens a page, named Back, 44px to tap", () => {
  render(<TopBar back="/start" />);
  const back = screen.getByRole("link", { name: "Back" });
  expect(back).toHaveAttribute("href", "/start");
  expect(classesOf(back)).toEqual(expect.arrayContaining(["size-11", "text-sub"]));
  expect(back.querySelector("svg")).toHaveAttribute("width", "24");
});

it("on a page opened from a tab, has the page's title centred in the Headline style, in place of the wordmark", () => {
  render(<TopBar title="Match" back="/command" />);
  const title = screen.getByRole("heading", { level: 1, name: "Match" });
  expect(classesOf(title)).toContain("text-headline");
  expect(classesOf(title.parentElement!)).toEqual(expect.arrayContaining(["absolute", "inset-0", "justify-center"]));
  expect(screen.queryByText("Vector")).toBeNull();
  expect(screen.getByRole("link", { name: "Back" })).toHaveAttribute("href", "/command");
});

it("can have Back that goes back a step on the same page", () => {
  const goBack = jest.fn();
  render(<TopBar back={goBack} />);
  const back = screen.getByRole("button", { name: "Back" });
  expect(classesOf(back)).toContain("size-11");
  fireEvent.click(back);
  expect(goBack).toHaveBeenCalledTimes(1);
});
