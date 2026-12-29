/**
 * The Vector wordmark (#113): an emerald dot, then VECTOR in bold capitals with +12% tracking,
 * written one way everywhere (docs/design.md). Screen readers read "Vector".
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import fs from "fs";
import React from "react";
import { render, screen } from "@testing-library/react";
import { codeFiles, fromRoot } from "@/lib/testing/screen-files";
import { PictureWordmark, WORDMARK_FONT, Wordmark } from "./Wordmark";

it("reads as \"Vector\" to a screen reader, with the dot hidden", () => {
  const { container } = render(<Wordmark size={13} />);
  expect(container.textContent).toBe("Vector");
  expect(screen.getByText("Vector")).toBeInTheDocument();
  const hidden = container.querySelectorAll('[aria-hidden="true"]');
  expect(hidden).toHaveLength(1);
  expect(hidden[0]).toBeEmptyDOMElement();
});

it("shows the word in bold capitals with +12% tracking", () => {
  render(<Wordmark size={13} />);
  expect(screen.getByText("Vector")).toHaveStyle({ textTransform: "uppercase", fontWeight: "700", letterSpacing: "0.12em" });
});

it.each([
  [13, "6.5px"],
  [28, "14px"],
])("at %ipx letters, draws the dot half their height (%s)", (size, dot) => {
  const { container } = render(<Wordmark size={size} />);
  expect(screen.getByText("Vector")).toHaveStyle({ fontSize: `${size}px` });
  expect(container.querySelector('[aria-hidden="true"]')).toHaveStyle({ width: dot, height: dot });
});

it("draws the dot in the action colour (emerald-500) and the word in ink (zinc-50)", () => {
  const { container } = render(<Wordmark size={13} />);
  expect(container.querySelector('[aria-hidden="true"]')).toHaveClass("bg-action", "rounded-full");
  expect(screen.getByText("Vector")).toHaveClass("text-ink");
});

describe("in the share pictures", () => {
  // The image generator reads plain styles only, so the same look is written without classes.
  it("is the same wordmark, in plain styles", () => {
    const { container } = render(<PictureWordmark size={28} />);
    expect(container.textContent).toBe("Vector");
    expect(container.querySelectorAll("[class]")).toHaveLength(0);
    const word = screen.getByText("Vector");
    expect(word).toHaveStyle({
      fontSize: "28px", fontWeight: "700", letterSpacing: "0.12em", textTransform: "uppercase", color: "#fafafa",
    });
    // The pictures draw bold only from the face they load for the wordmark: it doesn't fake bold.
    expect(word).toHaveStyle({ fontFamily: WORDMARK_FONT });
    const dot = container.querySelector('[aria-hidden="true"]');
    expect(dot).toHaveStyle({ width: "14px", height: "14px", background: "#10b981" });
    expect(dot).toBeEmptyDOMElement();
  });
});

it("is the only place the name is written as a mark: no other screen or picture writes it its own way", () => {
  // The name on its own, as a heading or logo would write it: ">Vector<", {"Vector"}, or VECTOR anywhere.
  const nameAlone = />\s*(?:Vector|VECTOR)\s*<|["'`](?:Vector|VECTOR)["'`]/;
  const capitals = /\bVECTOR\b/;
  const found = codeFiles()
    .filter((file) => fromRoot(file) !== "components/Wordmark.tsx")
    .filter((file) => {
      const text = fs.readFileSync(file, "utf8");
      return nameAlone.test(text) || capitals.test(text);
    })
    .map(fromRoot);
  expect(found).toEqual([]);
});
