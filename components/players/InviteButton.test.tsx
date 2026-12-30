/**
 * The Invite sheet (#66): it makes the Invite as it opens and shows its QR
 * code, drawn in the browser, so it can be handed over at the court. Share
 * appears where the phone offers it, next to Copy link and the optional
 * email. Every name is made up.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

jest.mock("qrcode", () => ({
  __esModule: true,
  default: { toString: jest.fn(async (url: string) => `<svg data-url="${url}"></svg>`) },
}));

import InviteButton from "./InviteButton";

const fetchMock = jest.fn();
const writeText = jest.fn();
const share = jest.fn();

function created(token = "tok-1") {
  return { ok: true, status: 200, json: async () => ({ token, url: `/invite/${token}` }) };
}

function openSheet() {
  render(<InviteButton playerId="p-jo" playerName="Jo Lane" playerFirstName="Jo" />);
  fireEvent.click(screen.getByRole("button", { name: "✦ Invite Jo" }));
}

beforeEach(() => {
  jest.clearAllMocks();
  global.fetch = fetchMock as unknown as typeof fetch;
  fetchMock.mockResolvedValue(created());
  writeText.mockResolvedValue(undefined);
  share.mockResolvedValue(undefined);
  Object.assign(navigator, { clipboard: { writeText }, share });
});

it("makes the Invite as it opens and shows its QR code", async () => {
  openSheet();

  const qr = await screen.findByRole("img", { name: "QR code for Jo Lane's Invite" });
  expect(qr.getAttribute("src")).toContain(encodeURIComponent(`${window.location.origin}/invite/tok-1`));
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(fetchMock).toHaveBeenCalledWith("/api/invite", expect.objectContaining({
    method: "POST",
    body: JSON.stringify({ playerId: "p-jo" }),
  }));
});

it("copies the Invite's link", async () => {
  openSheet();
  await screen.findByRole("img", { name: /QR code/ });

  fireEvent.click(screen.getByRole("button", { name: "Copy link" }));

  await waitFor(() => expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/invite/tok-1`));
  expect(await screen.findByText("Link copied")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Copy link" })).toBeInTheDocument();
});

it("shares the Invite's link with the phone's Share button", async () => {
  openSheet();
  await screen.findByRole("img", { name: /QR code/ });

  fireEvent.click(screen.getByRole("button", { name: "Share" }));

  await waitFor(() =>
    expect(share).toHaveBeenCalledWith({ title: "Jo Lane's history on Vector", url: `${window.location.origin}/invite/tok-1` }),
  );
});

it("has no Share button where the phone doesn't offer one", async () => {
  Object.assign(navigator, { share: undefined });
  openSheet();
  await screen.findByRole("img", { name: /QR code/ });

  expect(screen.queryByRole("button", { name: "Share" })).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Copy link" })).toBeInTheDocument();
});

it("still offers to send the Invite by email", async () => {
  openSheet();
  await screen.findByRole("img", { name: /QR code/ });

  fireEvent.change(screen.getByPlaceholderText("their@email.com"), { target: { value: "jo@example.com" } });
  fireEvent.click(screen.getByRole("button", { name: "Email the Invite →" }));

  expect(await screen.findByText("Invite sent")).toBeInTheDocument();
  expect(fetchMock).toHaveBeenLastCalledWith("/api/invite", expect.objectContaining({
    body: JSON.stringify({ playerId: "p-jo", email: "jo@example.com" }),
  }));
});

it("says on the email field why the email couldn't be sent, until the address is changed", async () => {
  openSheet();
  await screen.findByRole("img", { name: /QR code/ });
  fetchMock.mockResolvedValueOnce({ ok: false, status: 400, json: async () => ({ error: "That email address doesn't look right." }) });

  const field = screen.getByLabelText(/Send by email/);
  fireEvent.change(field, { target: { value: "jo@example" } });
  fireEvent.click(screen.getByRole("button", { name: "Email the Invite →" }));

  await waitFor(() => expect(field).toHaveAttribute("aria-invalid", "true"));
  expect(field).toHaveAccessibleDescription("That email address doesn't look right.");

  fireEvent.change(field, { target: { value: "jo@example.com" } });
  expect(field).not.toHaveAttribute("aria-invalid");
  expect(screen.queryByText("That email address doesn't look right.")).not.toBeInTheDocument();
});

it("says why when the Invite can't be made, and shows no code", async () => {
  fetchMock.mockResolvedValue({
    ok: false,
    status: 403,
    json: async () => ({ error: "You can send an Invite for someone you played with or recorded in a Match." }),
  });
  openSheet();

  expect(await screen.findByText("You can send an Invite for someone you played with or recorded in a Match.")).toBeInTheDocument();
  expect(screen.queryByRole("img", { name: /QR code/ })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Copy link" })).not.toBeInTheDocument();
});

it("makes one Invite even when tapped again while it's being made", async () => {
  let finish: (value: unknown) => void = () => {};
  fetchMock.mockReturnValueOnce(new Promise((resolve) => { finish = resolve; }));
  render(<InviteButton playerId="p-jo" playerName="Jo Lane" playerFirstName="Jo" />);
  const trigger = screen.getByRole("button", { name: "✦ Invite Jo" });

  fireEvent.click(trigger);
  fireEvent.click(screen.getByRole("button", { name: "Close" }));
  fireEvent.click(trigger);
  finish(created());

  expect(await screen.findByRole("img", { name: /QR code/ })).toBeInTheDocument();
  expect(fetchMock).toHaveBeenCalledTimes(1);
});
