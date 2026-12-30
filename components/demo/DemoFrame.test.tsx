/**
 * The Demo's header (#114) matches the app's: the wordmark above the invented Club's name, both
 * centred, with the Demo tag on the right. There is no gear and no Profile.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import React from "react";
import { render, screen } from "@testing-library/react";
import { DemoFrame } from "./DemoFrame";

const classesOf = (el: Element) => (el.getAttribute("class") ?? "").split(/\s+/);

it("puts the wordmark above the invented Club's name, centred, with the Demo tag on the right", () => {
  render(
    <DemoFrame clubName="Harbour Lane Pickleball" active="home">
      <p>Screen</p>
    </DemoFrame>,
  );
  expect(screen.getByRole("banner")).toBeInTheDocument();
  const wordmark = screen.getByText("Vector");
  const club = screen.getByText("Harbour Lane Pickleball");
  expect(wordmark).toHaveStyle({ fontSize: "12px" });
  expect(Boolean(wordmark.compareDocumentPosition(club) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(true);
  expect(classesOf(club)).toEqual(expect.arrayContaining(["truncate", "text-headline", "text-ink"]));
  const centre = wordmark.closest(".inset-x-15");
  expect(centre).not.toBeNull();
  expect(centre).toContainElement(club);
  const tag = screen.getByText("Demo", { selector: "header span" });
  expect(tag).toHaveTextContent("Demo");
  expect(centre).not.toContainElement(tag as HTMLElement);
});

it("has no gear and no Profile", () => {
  render(
    <DemoFrame clubName="Harbour Lane Pickleball" active="home">
      <p>Screen</p>
    </DemoFrame>,
  );
  expect(screen.queryByRole("link", { name: "Admin" })).not.toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "Profile" })).not.toBeInTheDocument();
});
