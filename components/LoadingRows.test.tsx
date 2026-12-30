/**
 * Loading (#120, docs/design.md): zinc-800 shapes stand in for a list's rows while it loads,
 * instead of words or a spinner. Screen readers hear what is loading.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import React from "react";
import { render, screen } from "@testing-library/react";
import { LoadingRows } from "./LoadingRows";

it("stands zinc-800 shapes in for the rows, in a card", () => {
  const { container } = render(<LoadingRows label="Loading the Event" />);

  const card = container.querySelector(".card")!;
  expect(card).not.toBeNull();
  const shapes = card.querySelectorAll(".bg-raised");
  expect(shapes.length).toBeGreaterThanOrEqual(9); // three rows: a circle and two lines each
  expect(screen.queryByText(/Loading…/)).not.toBeInTheDocument();
});

it("tells screen readers what is loading", () => {
  render(<LoadingRows label="Loading the Event" />);
  expect(screen.getByRole("status", { name: "Loading the Event" })).toHaveAttribute("aria-busy", "true");
});

it("draws as many rows as asked", () => {
  const { container } = render(<LoadingRows label="Loading Events" rows={5} />);
  expect(container.querySelectorAll("[data-row]")).toHaveLength(5);
});
