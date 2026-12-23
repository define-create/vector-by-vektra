/**
 * The Admin's join link screen (#59): the link with copy and share buttons,
 * its QR code, and Replace link.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

jest.mock("qrcode", () => ({
  toString: jest.fn(async (text: string) => `<svg data-text="${text}"></svg>`),
}));

import AdminJoinLinkPage from "./page";

const FIRST = "https://vector.example/join/first-token";
const SECOND = "https://vector.example/join/second-token";

const writeText = jest.fn();
const share = jest.fn();
let current: string;

beforeEach(() => {
  jest.clearAllMocks();
  current = FIRST;
  Object.assign(navigator, { clipboard: { writeText }, share });
  writeText.mockResolvedValue(undefined);
  share.mockResolvedValue(undefined);
  global.fetch = jest.fn(async (_url: string, init?: RequestInit) => {
    if (init?.method === "POST") current = SECOND;
    return { ok: true, status: 200, json: async () => ({ clubName: "Founders Club", url: current }) };
  }) as unknown as typeof fetch;
});

it("shows the Club's join link and its QR code", async () => {
  render(<AdminJoinLinkPage />);

  expect(await screen.findByText(FIRST)).toBeInTheDocument();
  expect(screen.getByText("Founders Club")).toBeInTheDocument();
  const qr = await screen.findByRole("img", { name: "QR code for the join link" });
  expect(decodeURIComponent(qr.getAttribute("src")!)).toContain(`data-text="${FIRST}"`);
});

it("copies the link", async () => {
  render(<AdminJoinLinkPage />);
  fireEvent.click(await screen.findByRole("button", { name: "Copy" }));

  expect(writeText).toHaveBeenCalledWith(FIRST);
  expect(await screen.findByRole("button", { name: "Copied" })).toBeInTheDocument();
});

it("shares the link", async () => {
  render(<AdminJoinLinkPage />);
  fireEvent.click(await screen.findByRole("button", { name: "Share" }));

  expect(share).toHaveBeenCalledWith({ title: "Join Founders Club on Vector", url: FIRST });
});

it("replaces the link after saying the old one stops working", async () => {
  render(<AdminJoinLinkPage />);
  fireEvent.click(await screen.findByRole("button", { name: "Replace link" }));

  expect(screen.getByText(/the old link and QR code stop working at once/i)).toBeInTheDocument();
  expect(global.fetch).not.toHaveBeenCalledWith("/api/admin/club/join-link", { method: "POST" });

  fireEvent.click(screen.getByRole("button", { name: "Replace" }));

  await waitFor(() => expect(global.fetch).toHaveBeenCalledWith("/api/admin/club/join-link", { method: "POST" }));
  expect(await screen.findByText(SECOND)).toBeInTheDocument();
  expect(screen.queryByText(FIRST)).not.toBeInTheDocument();
});

it("keeps the link when replacing is cancelled", async () => {
  render(<AdminJoinLinkPage />);
  fireEvent.click(await screen.findByRole("button", { name: "Replace link" }));
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

  expect(screen.getByText(FIRST)).toBeInTheDocument();
  expect(global.fetch).toHaveBeenCalledTimes(1);
});
