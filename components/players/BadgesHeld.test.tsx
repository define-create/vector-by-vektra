/**
 * Your Badges on Profile (#90, #110): each Badge a Player holds, with its
 * drawing, its Club ("Every Club" for one that shows everywhere), what it
 * means, and the note that came with it. Nothing for a Player who holds none.
 * Every name is made up.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import { render, screen, within } from "@testing-library/react";
import { BadgesHeld } from "./BadgesHeld";

it("shows each Badge with its drawing, Club, what it means and its note", () => {
  render(
    <BadgesHeld
      badges={[
        { givenId: "g-1", id: "honour_founders", kind: "honour", name: "Founders", description: "Here from the start.", clubName: null, note: null },
        { givenId: "g-2", id: "honour_good_sport", kind: "honour", name: "Good Sport", description: "Plays the right way.", clubName: "River Smashers", note: "Always calls it fair" },
      ]}
    />,
  );

  expect(screen.getByText("Your Badges")).toBeInTheDocument();
  const [founders, sport] = within(screen.getByRole("list", { name: "Your Badges" })).getAllByRole("listitem");
  expect(within(founders).getByRole("img", { name: "Founders" })).toHaveAttribute("width", "32");
  expect(founders).toHaveTextContent("Founders");
  expect(founders).toHaveTextContent("Every Club");
  expect(within(sport).getByRole("img", { name: "Good Sport" })).toBeInTheDocument();
  expect(sport).toHaveTextContent("River Smashers");
  expect(sport).toHaveTextContent("Plays the right way.");
  expect(sport).toHaveTextContent("“Always calls it fair”");
});

it("shows nothing for a Player who holds none", () => {
  const { container } = render(<BadgesHeld badges={[]} />);
  expect(container).toBeEmptyDOMElement();
});
