/**
 * The Vector icons (#112, and Enter Match's eleven from #146): the 32 Tabler icons, drawn in the current colour on a 24px grid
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
  // Enter Match's (#146)
  "HistoryIcon", "LayoutBottombarIcon", "KeyboardIcon", "SunIcon", "MoonIcon", "MapPinIcon", "MinusIcon",
  "CircleCheckIcon", "UserPlusIcon", "RepeatIcon", "ArrowsExchangeIcon",
] as const;

const svgOf = (container: HTMLElement) => container.querySelector("svg")!;

it("has the 32 icons, and no others", () => {
  expect(Object.keys(Icons).filter((k) => k.endsWith("Icon")).sort()).toEqual([...NAMES].sort());
});

it("gives every icon its own drawing", () => {
  const drawings = NAMES.map((name) => {
    const Icon = Icons[name];
    return svgOf(render(<Icon />).container).innerHTML;
  });
  expect(drawings.every((d) => d.includes(" d=\""))).toBe(true);
  expect(new Set(drawings).size).toBe(NAMES.length);
});

describe.each(NAMES)("%s", (name) => {
  const Icon = Icons[name];

  it("is hidden from screen readers without a name", () => {
    const { container } = render(<Icon />);
    expect(svgOf(container)).toHaveAttribute("aria-hidden", "true");
    expect(screen.queryByRole("img")).toBeNull();
  });

  it("is an image with its name when given one", () => {
    render(<Icon label="Open it" />);
    expect(screen.getByRole("img", { name: "Open it" })).toBeInTheDocument();
  });

  it("draws on a 24px grid with a 1.75 line in the current colour", () => {
    const svg = svgOf(render(<Icon />).container);
    expect(svg).toHaveAttribute("viewBox", "0 0 24 24");
    expect(svg).toHaveAttribute("fill", "none");
    expect(svg).toHaveAttribute("stroke", "currentColor");
    expect(svg).toHaveAttribute("stroke-width", "1.75");
  });

  it("is 20px unless sized, and sized by a prop", () => {
    expect(svgOf(render(<Icon />).container)).toHaveAttribute("width", "20");
    const sized = svgOf(render(<Icon size={24} />).container);
    expect(sized).toHaveAttribute("width", "24");
    expect(sized).toHaveAttribute("height", "24");
  });

  it("takes a class, for its colour or place", () => {
    expect(svgOf(render(<Icon className="text-meta" />).container)).toHaveClass("text-meta");
  });
});
