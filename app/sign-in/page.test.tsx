/**
 * Signing in with an emailed code (#54): the email step, six code boxes that
 * the phone can fill, pasting, a wrong code, and no password (#97).
 * Also what happens to a Guest (#60), the way back to the Start screen
 * for newcomers (#96), and the signed-out layout with its notices (#127).
 * Every email is made up.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

const push = jest.fn();
let params = new URLSearchParams();
jest.mock("next/navigation", () => ({
  useRouter: () => ({ push, refresh: jest.fn() }),
  useSearchParams: () => params,
}));

const signIn = jest.fn();
jest.mock("next-auth/react", () => ({ signIn: (...args: unknown[]) => signIn(...args) }));

import SignInPage from "./page";

const fetchMock = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  params = new URLSearchParams();
  localStorage.clear();
  global.fetch = fetchMock as unknown as typeof fetch;
  fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({ message: "Check your email." }) });
  signIn.mockResolvedValue({ ok: true, error: null });
});

async function askForCode(email = "riley@example.com") {
  render(<SignInPage />);
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: email } });
  fireEvent.click(screen.getByRole("button", { name: "Email me a code" }));
  await screen.findByRole("heading", { level: 1, name: "Check your email" });
}

const boxes = () => screen.getAllByRole("textbox", { name: /digit/i });
const classesOf = (el: Element) => el.className.split(/\s+/);
const inOrder = (els: HTMLElement[]) => {
  for (let i = 1; i < els.length; i++) {
    expect(els[i - 1].compareDocumentPosition(els[i]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  }
};

it("starts with Back to Start, the title and its line, then Email and Email me a code, and New here? Start tracking at the bottom", () => {
  render(<SignInPage />);
  const back = screen.getByRole("link", { name: "Back" });
  expect(back).toHaveAttribute("href", "/start");
  inOrder([
    back,
    screen.getByRole("heading", { level: 1, name: "Sign in" }),
    screen.getByText("We'll email you a 6-digit code. No password to remember."),
    screen.getByRole("textbox", { name: "Email" }),
    screen.getByRole("button", { name: "Email me a code" }),
    screen.getByText(/New here\?/),
    screen.getByRole("link", { name: "Start tracking" }),
  ]);
});

it("gives Check your email the page: its own title, the email in bold, and Back to the Email step", async () => {
  await askForCode();
  expect(screen.queryByRole("heading", { name: "Sign in" })).not.toBeInTheDocument();
  const email = screen.getByText("riley@example.com");
  expect(email.closest("p")).toHaveTextContent("We sent a 6-digit code to riley@example.com.");
  expect(classesOf(email)).toEqual(expect.arrayContaining(["font-semibold", "text-ink"]));

  fireEvent.click(screen.getByRole("button", { name: "Back" }));
  expect(screen.getByRole("heading", { level: 1, name: "Sign in" })).toBeInTheDocument();
  expect(screen.getByRole("textbox", { name: "Email" })).toHaveValue("riley@example.com");
});

it("has Send a new code, then Use a different email in zinc-300, which goes back to the Email step", async () => {
  await askForCode();
  const again = screen.getByRole("button", { name: "Send a new code" });
  const other = screen.getByRole("button", { name: "Use a different email" });
  inOrder([boxes()[5], again, other]);
  expect(classesOf(again)).toContain("text-action-text");
  expect(classesOf(other)).toContain("text-sub");

  fireEvent.click(other);
  expect(screen.getByRole("heading", { level: 1, name: "Sign in" })).toBeInTheDocument();
});

it("rings every box in rose-400 for a wrong code, and screen readers announce the reason", async () => {
  signIn.mockResolvedValue({ ok: false, error: "CredentialsSignin" });
  await askForCode();

  fireEvent.change(boxes()[0], { target: { value: "000000" } });

  expect(await screen.findByRole("alert")).toHaveTextContent("That code didn't work. Check it, or send a new one.");
  boxes().forEach((b) => {
    expect(b).toHaveAttribute("aria-invalid", "true");
    expect(classesOf(b)).toContain("ring-rose-400");
  });
  expect(boxes()[0]).toHaveFocus();
});

it("shows Too many tries as an error notice above the form, not on the field", async () => {
  fetchMock.mockResolvedValue({ ok: false, status: 429, json: async () => ({}) });
  render(<SignInPage />);
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: "riley@example.com" } });
  fireEvent.click(screen.getByRole("button", { name: "Email me a code" }));

  const notice = await screen.findByRole("alert");
  expect(notice).toHaveTextContent("Too many tries");
  expect(notice).toHaveTextContent("Wait a minute and try again.");
  inOrder([notice, screen.getByRole("textbox", { name: "Email" })]);
  expect(screen.getByRole("textbox", { name: "Email" })).not.toHaveAttribute("aria-invalid");
});

it("shows a mistyped email on the field itself", async () => {
  fetchMock.mockResolvedValue({ ok: false, status: 400, json: async () => ({ error: "Enter a valid email." }) });
  render(<SignInPage />);
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: "riley@example" } });
  fireEvent.click(screen.getByRole("button", { name: "Email me a code" }));

  await waitFor(() => expect(screen.getByRole("textbox", { name: "Email" })).toHaveAccessibleDescription("Enter a valid email."));
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

it.each([
  ["verified=true", "Email verified", "status"],
  ["reset=true", "Password updated", "status"],
  ["error=InvalidOrExpiredToken", "That verification link has expired", "alert"],
])("shows %s as a notice above the form, with its icon", (query, title, role) => {
  params = new URLSearchParams(query);
  render(<SignInPage />);
  const notice = screen.getByRole(role);
  expect(notice).toHaveTextContent(title);
  expect(notice.querySelector("svg")).not.toBeNull();
  inOrder([notice, screen.getByRole("textbox", { name: "Email" })]);
});

it("asks for a code for the email and then shows six code boxes", async () => {
  await askForCode();

  expect(fetchMock).toHaveBeenCalledWith(
    "/api/auth/email-code",
    expect.objectContaining({ method: "POST", body: JSON.stringify({ email: "riley@example.com" }) }),
  );
  expect(boxes()).toHaveLength(6);
  expect(boxes()[0]).toHaveAttribute("autocomplete", "one-time-code");
  expect(screen.getByText("riley@example.com")).toBeInTheDocument();
});

it("signs in once all six digits are typed", async () => {
  await askForCode();

  "482913".split("").forEach((d, i) => fireEvent.change(boxes()[i], { target: { value: d } }));

  await waitFor(() =>
    expect(signIn).toHaveBeenCalledWith("email-code", { email: "riley@example.com", code: "482913", redirect: false }),
  );
  await waitFor(() => expect(push).toHaveBeenCalledWith("/command"));
});

it("fills every box when the phone autofills the whole code into the first", async () => {
  await askForCode();

  fireEvent.change(boxes()[0], { target: { value: "482913" } });

  await waitFor(() => expect(signIn).toHaveBeenCalledWith("email-code", expect.objectContaining({ code: "482913" })));
});

it("fills every box when a whole code is pasted", async () => {
  await askForCode();

  fireEvent.paste(boxes()[2], { clipboardData: { getData: () => " 482 913 " } });

  await waitFor(() => expect(signIn).toHaveBeenCalledWith("email-code", expect.objectContaining({ code: "482913" })));
});

it("says so when the code doesn't work, and empties the boxes", async () => {
  signIn.mockResolvedValue({ ok: false, error: "CredentialsSignin" });
  await askForCode();

  fireEvent.change(boxes()[0], { target: { value: "000000" } });

  expect(await screen.findByText(/that code didn't work/i)).toBeInTheDocument();
  expect(boxes().map((b) => (b as HTMLInputElement).value).join("")).toBe("");
  expect(push).not.toHaveBeenCalled();
});

it("marks the code boxes for a wrong code only, never when a new code can't be sent", async () => {
  signIn.mockResolvedValue({ ok: false, error: "CredentialsSignin" });
  await askForCode();

  fireEvent.change(boxes()[0], { target: { value: "000000" } });
  await screen.findByText(/that code didn't work/i);
  expect(boxes()[0]).toHaveAttribute("aria-invalid", "true");

  fireEvent.change(boxes()[0], { target: { value: "4" } });
  expect(boxes()[0]).not.toHaveAttribute("aria-invalid");
  expect(screen.queryByText(/that code didn't work/i)).not.toBeInTheDocument();

  fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"));
  fireEvent.click(screen.getByRole("button", { name: "Send a new code" }));

  expect(await screen.findByText("Something went wrong. Please try again.")).toBeInTheDocument();
  boxes().forEach((b) => expect(b).not.toHaveAttribute("aria-invalid"));
});

it("can send a new code", async () => {
  await askForCode();
  fetchMock.mockClear();

  fireEvent.click(screen.getByRole("button", { name: "Send a new code" }));

  await waitFor(() => expect(fetchMock).toHaveBeenCalledWith("/api/auth/email-code", expect.anything()));
});

it("offers the emailed code only: no password, no \"Use a password instead\", no \"Forgot password\" (#97)", () => {
  render(<SignInPage />);
  expect(screen.getByText("We'll email you a 6-digit code. No password to remember.")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Email me a code" })).toBeInTheDocument();
  expect(screen.queryByPlaceholderText("Password")).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Use a password instead" })).not.toBeInTheDocument();
  expect(screen.queryByText(/forgot password/i)).not.toBeInTheDocument();
});

it("leads to neither the Demo nor registering with a password (#96)", () => {
  render(<SignInPage />);
  const hrefs = screen.getAllByRole("link").map((a) => a.getAttribute("href"));
  expect(hrefs).not.toContain("/demo");
  expect(hrefs).not.toContain("/register");
  expect(screen.queryByRole("button", { name: "Start tracking your games" })).not.toBeInTheDocument();
});

it("sends newcomers back to the Start screen (#96)", () => {
  render(<SignInPage />);
  expect(screen.getByRole("link", { name: "Start tracking" })).toHaveAttribute("href", "/start");
  expect(screen.getByRole("link", { name: "Back" })).toHaveAttribute("href", "/start");
});

it("offers no verification email to resend (#56)", () => {
  params = new URLSearchParams("registered=true&email=riley%40example.com");
  render(<SignInPage />);
  expect(screen.queryByText(/resend/i)).not.toBeInTheDocument();
});

it("returns to the page the visitor came from, but never to another site", async () => {
  params = new URLSearchParams("next=/join/abc");
  await askForCode();
  fireEvent.change(boxes()[0], { target: { value: "482913" } });
  await waitFor(() => expect(push).toHaveBeenCalledWith("/join/abc"));

  jest.clearAllMocks();
  params = new URLSearchParams("next=//elsewhere.example/x");
  document.body.innerHTML = "";
  await askForCode();
  fireEvent.change(boxes()[0], { target: { value: "482913" } });
  await waitFor(() => expect(push).toHaveBeenCalledWith("/command"));
});

it("ends this device's Guest once an Account with an email signs in (#60)", async () => {
  await askForCode();
  fireEvent.change(boxes()[0], { target: { value: "482913" } });

  await waitFor(() => expect(fetchMock).toHaveBeenCalledWith("/api/auth/guest", { method: "DELETE" }));
});
