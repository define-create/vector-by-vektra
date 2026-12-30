/**
 * The empty screen (#120, docs/design.md): a card with a round 52px icon, a Headline saying what
 * will appear here, a line of words (14px, zinc-400), and the one action that makes it appear.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import React from "react";
import { render, screen } from "@testing-library/react";
import { EmptyScreen } from "./EmptyScreen";
import { ButtonLink } from "./Button";
import { TrophyIcon } from "./VectorIcons";

const classesOf = (el: Element) => el.className.split(/\s+/);

it("says what will appear, in a card with a round 52px icon, a Headline and a line of words", () => {
  render(<EmptyScreen icon={TrophyIcon} title="No Events yet">A day of play becomes an Event, with its own Podium.</EmptyScreen>);

  const title = screen.getByRole("heading", { name: "No Events yet" });
  expect(classesOf(title)).toEqual(expect.arrayContaining(["text-headline", "text-ink"]));
  expect(classesOf(screen.getByText("A day of play becomes an Event, with its own Podium."))).toEqual(
    expect.arrayContaining(["text-small", "text-meta"]),
  );
  const card = title.closest(".card")!;
  expect(card).not.toBeNull();
  const icon = card.querySelector("svg")!.parentElement!;
  expect(classesOf(icon)).toEqual(expect.arrayContaining(["size-13", "rounded-full", "bg-raised"]));
});

it("offers the one action that makes it appear", () => {
  render(
    <EmptyScreen icon={TrophyIcon} title="No Events yet" action={<ButtonLink kind="main" href="/enter">Record a Match</ButtonLink>}>
      A day of play becomes an Event, with its own Podium.
    </EmptyScreen>,
  );

  expect(screen.getByRole("link", { name: "Record a Match" })).toHaveAttribute("href", "/enter");
});

it("can have no action, where nothing makes it appear", () => {
  render(<EmptyScreen icon={TrophyIcon} title="No Matches yet">Matches these Players play appear here.</EmptyScreen>);
  expect(screen.queryByRole("link")).not.toBeInTheDocument();
  expect(screen.queryByRole("button")).not.toBeInTheDocument();
});
