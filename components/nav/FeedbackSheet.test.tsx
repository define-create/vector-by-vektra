/**
 * The feedback sheet opens empty every time (#50). Every name is made up.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { FeedbackSheet } from "./FeedbackSheet";

const onClose = jest.fn();
const sheet = (open: boolean) => <FeedbackSheet open={open} onClose={onClose} userEmail="avery@example.com" />;
const subject = () => screen.getByLabelText(/Subject/);
const message = () => screen.getByLabelText("Message");
const type = (box: HTMLElement, value: string) => fireEvent.change(box, { target: { value } });
const send = async () => {
  fireEvent.click(screen.getByRole("button", { name: "Send Feedback" }));
  await act(async () => {});
};
const reply = (status: number, body: object = {}) =>
  (global.fetch = jest.fn(async () => ({ ok: status < 400, status, json: async () => body })) as never);

beforeEach(() => {
  onClose.mockClear();
  jest.useFakeTimers({ doNotFake: ["nextTick", "setImmediate", "queueMicrotask"] });
});
afterEach(() => jest.useRealTimers());

it("is empty again after it was closed with something typed and an error", async () => {
  reply(500, { error: "Try later" });
  const { rerender } = render(sheet(true));
  type(subject(), "Idea");
  type(message(), "More courts");
  await send();
  expect(screen.getByText("Try later")).toBeInTheDocument();
  expect(message()).toHaveValue("More courts");

  rerender(sheet(false));
  rerender(sheet(true));
  expect(subject()).toHaveValue("");
  expect(message()).toHaveValue("");
  expect(screen.queryByText("Try later")).not.toBeInTheDocument();
});

it("says thanks, closes by itself after 2 seconds, and opens with the form again", async () => {
  reply(200);
  const { rerender } = render(sheet(true));
  type(message(), "More courts");
  await send();
  expect(screen.getByText("Thanks for the feedback!")).toBeInTheDocument();
  expect(onClose).not.toHaveBeenCalled();
  act(() => jest.advanceTimersByTime(2000));
  expect(onClose).toHaveBeenCalledTimes(1);

  rerender(sheet(false));
  rerender(sheet(true));
  expect(screen.queryByText("Thanks for the feedback!")).not.toBeInTheDocument();
  expect(message()).toHaveValue("");
});

it("keeps the same sheet on the page, so it still slides", () => {
  const { rerender } = render(sheet(false));
  const dialog = screen.getByRole("dialog");
  expect(dialog).toHaveClass("translate-y-full");
  rerender(sheet(true));
  expect(screen.getByRole("dialog")).toBe(dialog);
  expect(dialog).toHaveClass("translate-y-0");
});
