/**
 * Loading (#120, docs/design.md): zinc-800 shapes stand in for a list's rows while it loads,
 * instead of words or a spinner. Screen readers hear what is loading.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import React from "react";
import { render, screen } from "@testing-library/react";
import { LoadingRows, LoadingShape } from "./LoadingRows";

it("stands zinc-800 shapes in for the rows, in a card", () => {
  const { container } = render(<LoadingRows label="Loading the Event" />);

  const card = container.querySelector(".card")!;
  expect(card).not.toBeNull();
  const shapes = card.querySelectorAll(".bg-raised");
  expect(shapes.length).toBeGreaterThanOrEqual(9); // three rows: a circle and two lines each
  expect(screen.queryByText(/Loading…/)).not.toBeInTheDocument();
});

it("tells screen readers what is loading, in words they read out", () => {
  render(<LoadingRows label="Loading the Event" />);
  const status = screen.getByRole("status");
  expect(status).toHaveTextContent("Loading the Event");
  expect(status).not.toHaveAttribute("aria-busy");
});

it("draws one line a row, with no circle, for a list of names alone", () => {
  const { container } = render(<LoadingRows label="Loading Events" namesOnly />);
  for (const row of container.querySelectorAll("[data-row]")) expect(row.querySelectorAll(".bg-raised")).toHaveLength(1);
});

it("stands one shape in for something that isn't a list, and says what is loading", () => {
  render(<LoadingShape label="Loading your Ratings" className="h-48 rounded-control" />);
  const shape = screen.getByRole("status");
  expect(shape).toHaveTextContent("Loading your Ratings");
  expect(shape.className.split(/\s+/)).toEqual(expect.arrayContaining(["bg-raised", "h-48"]));
});

it("draws as many rows as asked", () => {
  const { container } = render(<LoadingRows label="Loading Events" rows={5} />);
  expect(container.querySelectorAll("[data-row]")).toHaveLength(5);
});
