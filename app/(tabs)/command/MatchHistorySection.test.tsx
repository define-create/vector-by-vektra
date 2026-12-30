/**
 * Home's Matches (#137): Recent Matches as Match rows, with no filter above them. Every name is
 * made up.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import { render, screen, within } from "@testing-library/react";

jest.mock("next/cache", () => ({ unstable_cache: (fn: unknown) => fn }));
jest.mock("@/lib/db", () => ({ prisma: {} }));
jest.mock("@/lib/services/disputes", () => ({ disputedMatchIds: jest.fn() }));
jest.mock("next/navigation", () => ({ useRouter: () => ({ push: jest.fn(), refresh: jest.fn() }) }));

import { MatchHistoryView } from "./MatchHistorySection";
import { buildDemoCommandData } from "@/lib/services/demo-command-data";
import type { LastMatch } from "@/lib/services/command";

const data = buildDemoCommandData("Sam Rivera");
const MATCH = data.recentMatchHistory[0]!;
const seven: LastMatch[] = Array.from({ length: 7 }, (_, i) => ({ ...MATCH, id: `m-${7 - i}` }));

it("lists the 5 newest Matches, with no filter to narrow them", () => {
  render(<MatchHistoryView data={{ ...data, recentMatchHistory: seven }} />);
  const rows = within(screen.getByRole("list", { name: "Recent Matches" })).getAllByRole("link");
  expect(rows).toHaveLength(5);
  expect(screen.queryByRole("button", { name: /All Matches/ })).toBeNull();
});
