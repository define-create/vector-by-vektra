/**
 * A list in a card (#117, docs/design.md): rows at least 52px tall, with hairline dividers between
 * them, and a chevron at the end of a row that opens something.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import React from "react";
import { render, screen } from "@testing-library/react";
import { List, ListRow } from "./List";

const classesOf = (el: Element) => el.className.split(/\s+/);

it("sits in a card, with hairline dividers between its rows", () => {
  render(
    <List label="Clubs">
      <ListRow>Riverside</ListRow>
      <ListRow>Hilltop</ListRow>
    </List>,
  );
  const list = screen.getByRole("list", { name: "Clubs" });
  expect(classesOf(list)).toEqual(expect.arrayContaining(["card", "py-0", "divide-y", "divide-white/6"]));
  expect(screen.getAllByRole("listitem")).toHaveLength(2);
});

it("has rows at least 52px tall", () => {
  render(
    <List>
      <ListRow>Riverside</ListRow>
    </List>,
  );
  expect(classesOf(screen.getByRole("listitem"))).toEqual(expect.arrayContaining(["min-h-13", "flex", "items-center"]));
});

it("ends a row that opens something in a chevron, and the whole row is the link", () => {
  render(
    <List>
      <ListRow href="/clubs/riverside">Riverside</ListRow>
    </List>,
  );
  const link = screen.getByRole("link", { name: "Riverside" });
  expect(link).toHaveAttribute("href", "/clubs/riverside");
  expect(classesOf(link)).toEqual(expect.arrayContaining(["min-h-13", "flex", "items-center"]));
  expect(link.lastElementChild?.tagName.toLowerCase()).toBe("svg");
});

it("has no chevron on a row that opens nothing", () => {
  render(
    <List>
      <ListRow>Riverside</ListRow>
    </List>,
  );
  expect(screen.queryByRole("link")).toBeNull();
  expect(screen.getByRole("listitem").querySelector("svg")).toBeNull();
});
