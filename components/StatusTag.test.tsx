/**
 * The status tag (#139): one shared piece, in three kinds, Good, Warning and Plain.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import { render, screen } from "@testing-library/react";

import { StatusTag } from "./StatusTag";

it.each([
  ["good", "Above Club average", ["bg-action/14", "text-action-text"]],
  ["warning", "Disputed", ["bg-amber-400/14", "text-warn"]],
  ["plain", "Unclaimed", ["bg-raised", "text-sub"]],
] as const)("a %s tag has its own colours", (tone, words, colours) => {
  render(<StatusTag tone={tone}>{words}</StatusTag>);
  expect(screen.getByText(words)).toHaveClass("h-5.5", "rounded-full", "px-2", "text-caption", "font-semibold", ...colours);
});

it("is Plain unless it says otherwise", () => {
  render(<StatusTag>Unclaimed</StatusTag>);
  expect(screen.getByText("Unclaimed")).toHaveClass("bg-raised", "text-sub");
});
