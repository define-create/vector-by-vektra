/**
 * A switch (#119, docs/design.md): every on/off setting. 48 × 28, emerald-500 when on and
 * zinc-700 when off, with a white knob. Screen readers hear it as a switch.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { Switch } from "./Switch";

const classesOf = (el: Element) => el.className.split(/\s+/);

it("is a switch to screen readers, named for its setting, saying whether it is on", () => {
  render(<Switch label="Any four" checked onChange={jest.fn()} />);
  expect(screen.getByRole("switch", { name: "Any four" })).toHaveAttribute("aria-checked", "true");
});

it("is 48 × 28 with a white knob, and still a 44px tap", () => {
  render(<Switch label="Any four" checked={false} onChange={jest.fn()} />);
  const toggle = screen.getByRole("switch", { name: "Any four" });
  expect(classesOf(toggle)).toEqual(expect.arrayContaining(["h-7", "w-12", "rounded-full", "relative", "after:absolute", "after:-inset-2"]));
  expect(classesOf(toggle.firstElementChild!)).toEqual(expect.arrayContaining(["h-6", "w-6", "rounded-full", "bg-white"]));
});

it("is emerald-500 when on and zinc-700 when off, the knob at the end it points to", () => {
  const { rerender } = render(<Switch label="Any four" checked onChange={jest.fn()} />);
  const toggle = () => screen.getByRole("switch", { name: "Any four" });
  expect(classesOf(toggle())).toContain("bg-action");
  expect(classesOf(toggle().firstElementChild!)).toContain("translate-x-5");
  rerender(<Switch label="Any four" checked={false} onChange={jest.fn()} />);
  expect(classesOf(toggle())).toContain("bg-zinc-700");
  expect(classesOf(toggle().firstElementChild!)).toContain("translate-x-0");
});

it("turns the setting the other way when tapped", () => {
  const changed = jest.fn();
  const { rerender } = render(<Switch label="Any four" checked={false} onChange={changed} />);
  fireEvent.click(screen.getByRole("switch"));
  expect(changed).toHaveBeenLastCalledWith(true);
  rerender(<Switch label="Any four" checked onChange={changed} />);
  fireEvent.click(screen.getByRole("switch"));
  expect(changed).toHaveBeenLastCalledWith(false);
});

it("can't be turned while disabled", () => {
  const changed = jest.fn();
  render(<Switch label="Any four" checked={false} disabled onChange={changed} />);
  fireEvent.click(screen.getByRole("switch"));
  expect(changed).not.toHaveBeenCalled();
});

it("can be named by words beside it", () => {
  render(
    <>
      <p id="opt-out">Hide me from Projections</p>
      <Switch labelledBy="opt-out" checked={false} onChange={jest.fn()} />
    </>,
  );
  expect(screen.getByRole("switch", { name: "Hide me from Projections" })).toBeInTheDocument();
});
