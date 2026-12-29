/**
 * The Vector icons (#112): the 21 Tabler icons, drawn in the current colour on a 24px grid
 * with a 1.75 line, and hidden from screen readers unless given a name.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import React from "react";
import { render, screen } from "@testing-library/react";
import * as Icons from "./VectorIcons";

const NAMES = [
  "HomeIcon", "CirclePlusIcon", "PlusIcon", "ChartBarIcon", "UserIcon", "SettingsIcon", "MessageIcon",
  "InfoCircleIcon", "Share2Icon", "ChevronDownIcon", "ChevronRightIcon", "XIcon", "CheckIcon",
  "AlertTriangleIcon", "SearchIcon", "TrophyIcon", "CalendarIcon", "UsersIcon", "CopyIcon", "FlagIcon", "BoltIcon",
] as const;

type IconComponent = (props: { size?: number; label?: string; className?: string }) => React.ReactElement;
const icon = (name: string) => (Icons as unknown as Record<string, IconComponent>)[name];

it("has the 21 icons, and no others", () => {
  expect(Object.keys(Icons).filter((k) => k.endsWith("Icon")).sort()).toEqual([...NAMES].sort());
});

describe.each(NAMES)("%s", (name) => {
  const Icon = icon(name);

  it("is hidden from screen readers without a name", () => {
    const { container } = render(<Icon />);
    expect(container.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
    expect(screen.queryByRole("img")).toBeNull();
  });

  it("is an image with its name when given one", () => {
    render(<Icon label="Open it" />);
    expect(screen.getByRole("img", { name: "Open it" })).toBeInTheDocument();
  });

  it("draws its shape", () => {
    const { container } = render(<Icon />);
    expect(container.querySelectorAll("svg path").length).toBeGreaterThan(0);
  });
});

describe("drawing", () => {
  it("draws on a 24px grid with a 1.75 line in the current colour", () => {
    const { container } = render(<Icons.HomeIcon />);
    const svg = container.querySelector("svg")!;
    expect(svg).toHaveAttribute("viewBox", "0 0 24 24");
    expect(svg).toHaveAttribute("fill", "none");
    expect(svg).toHaveAttribute("stroke", "currentColor");
    expect(svg).toHaveAttribute("stroke-width", "1.75");
  });

  it("is 20px unless sized", () => {
    const { container } = render(<Icons.HomeIcon />);
    expect(container.querySelector("svg")).toHaveAttribute("width", "20");
    expect(container.querySelector("svg")).toHaveAttribute("height", "20");
  });

  it("is sized by a prop", () => {
    const { container } = render(<Icons.HomeIcon size={24} />);
    expect(container.querySelector("svg")).toHaveAttribute("width", "24");
    expect(container.querySelector("svg")).toHaveAttribute("height", "24");
  });

  it("takes a class, for its colour or place", () => {
    const { container } = render(<Icons.HomeIcon className="text-meta" />);
    expect(container.querySelector("svg")).toHaveClass("text-meta");
  });
});
