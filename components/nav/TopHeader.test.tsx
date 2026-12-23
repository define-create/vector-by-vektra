/**
 * The top of every screen shows the Club you're in (#58).
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import React from "react";
import { render, screen } from "@testing-library/react";

jest.mock("next-auth/react", () => ({ useSession: () => ({ data: null }) }));

import TopHeader from "./TopHeader";

it("shows the Club's name", () => {
  render(<TopHeader clubName="Founders Club" />);
  expect(screen.getByText("Founders Club")).toBeInTheDocument();
});

it("shows no name when there's no Club to show", () => {
  render(<TopHeader clubName={null} />);
  expect(screen.queryByText("Founders Club")).not.toBeInTheDocument();
});
