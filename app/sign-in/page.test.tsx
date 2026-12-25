/**
 * Signing in with an emailed code (#54): the email step, six code boxes that
 * the phone can fill, pasting, a wrong code, and "Use a password instead".
 * Also the hint for newcomers (#59), what happens to a Guest (#60), and
 * starting with only a name (#83).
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
  fireEvent.change(screen.getByPlaceholderText("Email"), { target: { value: email } });
  fireEvent.click(screen.getByRole("button", { name: "Email me a code" }));
  await screen.findByText(/check your email/i);
}

const boxes = () => screen.getAllByRole("textbox", { name: /digit/i });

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

it("can send a new code", async () => {
  await askForCode();
  fetchMock.mockClear();

  fireEvent.click(screen.getByRole("button", { name: "Send a new code" }));

  await waitFor(() => expect(fetchMock).toHaveBeenCalledWith("/api/auth/email-code", expect.anything()));
});

it("still signs in with a password for those who prefer it", async () => {
  render(<SignInPage />);

  fireEvent.click(screen.getByRole("button", { name: "Use a password instead" }));
  fireEvent.change(screen.getByPlaceholderText("Email"), { target: { value: "casey@example.com" } });
  fireEvent.change(screen.getByPlaceholderText("Password"), { target: { value: "correct horse" } });
  fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

  await waitFor(() =>
    expect(signIn).toHaveBeenCalledWith("credentials", {
      email: "casey@example.com",
      password: "correct horse",
      redirect: false,
    }),
  );
  await waitFor(() => expect(push).toHaveBeenCalledWith("/command"));
});

it("tells visitors without a link to ask a member for the Club's link or QR code (#59)", () => {
  render(<SignInPage />);
  expect(screen.getByText("New to the Club? Ask a member for its link or QR code.")).toBeInTheDocument();
});

it("offers visitors without a link a look around the demo (#74)", () => {
  render(<SignInPage />);
  expect(screen.getByRole("link", { name: "Look around the demo" })).toHaveAttribute("href", "/demo");
});

describe("Start tracking your games (#83)", () => {
  it("takes a name, signs in as the new Guest, and opens the first Match", async () => {
    fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({ status: "guest" }) });
    render(<SignInPage />);
    expect(screen.getByRole("heading", { name: "Start tracking your games" })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Your name"), { target: { value: "Sam Rivera" } });
    fireEvent.click(screen.getByRole("button", { name: "Start" }));

    await waitFor(() => expect(push).toHaveBeenCalledWith("/enter"));
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/start",
      expect.objectContaining({ method: "POST", body: JSON.stringify({ name: "Sam Rivera" }) }),
    );
    expect(signIn).toHaveBeenCalledWith("guest", { redirect: false });
  });

  it("says what went wrong, and stays", async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 400, json: async () => ({ error: "Enter your name, up to 50 characters." }) });
    render(<SignInPage />);
    fireEvent.change(screen.getByLabelText("Your name"), { target: { value: "x" } });
    fireEvent.click(screen.getByRole("button", { name: "Start" }));
    expect(await screen.findByText("Enter your name, up to 50 characters.")).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
  });

  it("no longer offers the waitlist", () => {
    render(<SignInPage />);
    expect(screen.queryByText("Start your club, coming soon")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Email for the waitlist")).not.toBeInTheDocument();
  });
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
