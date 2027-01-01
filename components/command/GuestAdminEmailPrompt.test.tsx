/**
 * Home's ask to a Guest Admin on a later Club Day (#84): once per Club on
 * this phone, dismissable, and it opens the "add an email" code flow.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import { fireEvent, render, screen } from "@testing-library/react";

jest.mock("next/navigation", () => ({ useRouter: () => ({ refresh: jest.fn() }) }));
jest.mock("next-auth/react", () => ({ signIn: jest.fn() }));

import { GuestAdminEmailPrompt } from "./GuestAdminEmailPrompt";

const ASK = /doesn't depend on this phone/i;

beforeEach(() => window.localStorage.clear());

it("asks in an Information notice, and opens the code flow", () => {
  render(<GuestAdminEmailPrompt clubId="club-alex" clubName="Harbour Paddlers" />);
  expect(screen.getByLabelText("Information")).toBeInTheDocument();
  // The notice's title is the action it asks for (#141).
  expect(screen.getByText("Add your email", { selector: "p" })).toBeInTheDocument();
  expect(screen.getByText(ASK)).toHaveTextContent(
    "So Harbour Paddlers doesn't depend on this phone. If you lose it, you keep your Account and the Club.",
  );
  fireEvent.click(screen.getByRole("button", { name: "Add your email" }));
  expect(screen.getByRole("dialog", { name: "Add your email" })).toBeInTheDocument();
});

it("keeps the code flow open when Home is drawn again, and doesn't ask again after", () => {
  const { rerender, unmount } = render(<GuestAdminEmailPrompt clubId="club-alex" clubName="Harbour Paddlers" />);
  fireEvent.click(screen.getByRole("button", { name: "Add your email" }));
  rerender(<GuestAdminEmailPrompt clubId="club-alex" clubName="Harbour Paddlers" />);
  expect(screen.getByRole("dialog", { name: "Add your email" })).toBeInTheDocument();
  unmount();

  render(<GuestAdminEmailPrompt clubId="club-alex" clubName="Harbour Paddlers" />);
  expect(screen.queryByText(ASK)).not.toBeInTheDocument();
});

it("asks only the first time, even when it wasn't answered", () => {
  const { unmount } = render(<GuestAdminEmailPrompt clubId="club-alex" clubName="Harbour Paddlers" />);
  expect(screen.getByText(ASK)).toBeInTheDocument();
  unmount();
  render(<GuestAdminEmailPrompt clubId="club-alex" clubName="Harbour Paddlers" />);
  expect(screen.queryByText(ASK)).not.toBeInTheDocument();
});

it("stays up when Home is drawn again on the same visit, as after Accept (#157)", () => {
  const { rerender, unmount } = render(<GuestAdminEmailPrompt clubId="club-alex" clubName="Harbour Paddlers" />);
  rerender(<GuestAdminEmailPrompt clubId="club-alex" clubName="Harbour Paddlers" />);
  rerender(<GuestAdminEmailPrompt clubId="club-alex" clubName="Harbour Paddlers" />);
  expect(screen.getByText(ASK)).toBeInTheDocument();
  unmount();

  // Noted when it first showed: the next visit doesn't ask.
  render(<GuestAdminEmailPrompt clubId="club-alex" clubName="Harbour Paddlers" />);
  expect(screen.queryByText(ASK)).not.toBeInTheDocument();
});

it("asks for a never-asked Club opened on the same visit, after putting another's away", () => {
  const { rerender } = render(<GuestAdminEmailPrompt clubId="club-alex" clubName="Harbour Paddlers" />);
  fireEvent.click(screen.getByRole("button", { name: "Not now" }));
  // The Club switcher refreshes Home with the other Club open.
  rerender(<GuestAdminEmailPrompt clubId="club-blake" clubName="Dune Rally" />);
  expect(screen.getByText(ASK)).toHaveTextContent("Dune Rally");
});

it("isn't asked again on this phone once put away", () => {
  const { unmount } = render(<GuestAdminEmailPrompt clubId="club-alex" clubName="Harbour Paddlers" />);
  fireEvent.click(screen.getByRole("button", { name: "Not now" }));
  expect(screen.queryByText(ASK)).not.toBeInTheDocument();
  unmount();

  render(<GuestAdminEmailPrompt clubId="club-alex" clubName="Harbour Paddlers" />);
  expect(screen.queryByText(ASK)).not.toBeInTheDocument();
});

it("asks again for another Club", () => {
  const { unmount } = render(<GuestAdminEmailPrompt clubId="club-alex" clubName="Harbour Paddlers" />);
  fireEvent.click(screen.getByRole("button", { name: "Not now" }));
  unmount();

  render(<GuestAdminEmailPrompt clubId="club-blake" clubName="Dune Rally" />);
  expect(screen.getByText(ASK)).toHaveTextContent("Dune Rally");
});
