/**
 * The signed-out top bar (#126, docs/design.md › Signed-out pages): 56px, the wordmark centred,
 * and Back on the left only where there's a step to go back to. No gear, Club or Profile.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { SignedOutTopBar } from "./SignedOutTopBar";

const classesOf = (el: Element) => el.className.split(/\s+/);

it("is 56px tall with the wordmark, and has no Back, gear or Profile without a step to go back to", () => {
  const { container } = render(<SignedOutTopBar />);
  const bar = container.firstElementChild!;
  expect(classesOf(bar)).toContain("h-14");
  const centre = screen.getByText("Vector").closest("div")!;
  expect(classesOf(centre)).toEqual(expect.arrayContaining(["absolute", "inset-0", "justify-center"]));
  expect(screen.queryByRole("link")).toBeNull();
  expect(screen.queryByRole("button")).toBeNull();
});

it("can have Back on the left that opens a page, named Back, 44px to tap", () => {
  render(<SignedOutTopBar back="/start" />);
  const back = screen.getByRole("link", { name: "Back" });
  expect(back).toHaveAttribute("href", "/start");
  expect(classesOf(back)).toEqual(expect.arrayContaining(["size-11", "text-sub"]));
  expect(back.querySelector("svg")).toHaveAttribute("width", "24");
});

it("can have Back that goes back a step on the same page", () => {
  const goBack = jest.fn();
  render(<SignedOutTopBar back={goBack} />);
  const back = screen.getByRole("button", { name: "Back" });
  expect(classesOf(back)).toContain("size-11");
  fireEvent.click(back);
  expect(goBack).toHaveBeenCalledTimes(1);
});
