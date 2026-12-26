/**
 * Your Honours on Profile (#90): each Honour a Player holds, with its Club
 * ("Every Club" for one that shows everywhere), what it means, and the note
 * that came with it. Nothing for a Player who holds none. Every name is made up.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import { render, screen, within } from "@testing-library/react";
import { HonoursHeld } from "./HonoursHeld";

it("shows each Honour with its Club, what it means and its note", () => {
  render(
    <HonoursHeld
      honours={[
        { id: "g-1", name: "Founders", description: "Here from the start.", clubName: null, note: null },
        { id: "g-2", name: "Good Sport", description: "Plays the right way.", clubName: "River Smashers", note: "Always calls it fair" },
      ]}
    />,
  );

  const [founders, sport] = within(screen.getByRole("list", { name: "Your Honours" })).getAllByRole("listitem");
  expect(founders).toHaveTextContent("Founders");
  expect(founders).toHaveTextContent("Every Club");
  expect(sport).toHaveTextContent("River Smashers");
  expect(sport).toHaveTextContent("Plays the right way.");
  expect(sport).toHaveTextContent("“Always calls it fair”");
});

it("shows nothing for a Player who holds none", () => {
  const { container } = render(<HonoursHeld honours={[]} />);
  expect(container).toBeEmptyDOMElement();
});
