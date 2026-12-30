/**
 * Home's Matches (#137): Recent Matches as Match rows, with no filter above them. Every name is
 * made up.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import { render, screen } from "@testing-library/react";

jest.mock("next/cache", () => ({ unstable_cache: (fn: unknown) => fn }));
jest.mock("@/lib/db", () => ({ prisma: {} }));
jest.mock("@/lib/services/disputes", () => ({ disputedMatchIds: jest.fn() }));
jest.mock("next/navigation", () => ({ useRouter: () => ({ push: jest.fn(), refresh: jest.fn() }) }));

import { MatchHistoryView } from "./MatchHistorySection";
import { buildDemoCommandData } from "@/lib/services/demo-command-data";

const data = buildDemoCommandData("Sam Rivera");

it("lists Recent Matches with no filter to narrow them", () => {
  render(<MatchHistoryView data={data} />);
  expect(screen.getByRole("list", { name: "Recent Matches" })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /All Matches/ })).toBeNull();
});
