/**
 * @jest-environment jsdom
 */

/**
 * Creating an Event whose name another Club's Event has (#81): the server
 * refuses it, and the sheet says why. Every name is made up.
 */

import "@testing-library/jest-dom";
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import EventSheet from "./EventSheet";

beforeEach(() => {
  global.fetch = jest.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    if (String(url) === "/api/events" && init?.method === "POST") {
      return {
        ok: false,
        status: 409,
        json: async () => ({ error: "tag_taken", message: "Another Club already has an Event called “Harbour Cup”. Choose another name." }),
      };
    }
    return { ok: true, status: 200, json: async () => ({ events: [] }) };
  }) as unknown as typeof fetch;
});

it("says the name is taken when another Club uses it, and stays open", async () => {
  const onPick = jest.fn();
  render(
    <EventSheet
      current={null}
      automatic={null}
      roster={[]}
      suggestions={[]}
      yourMatchesToday={0}
      onPick={onPick}
      onSwitch={jest.fn()}
      onMoved={jest.fn()}
      onRosterChange={jest.fn()}
      onCurrentDeleted={jest.fn()}
      onClose={jest.fn()}
    />,
  );
  fireEvent.change(screen.getByLabelText("Find or create an Event"), { target: { value: "Harbour Cup" } });
  const create = await screen.findByRole("button", { name: /Create Event/ }); // after the search answers
  await act(async () => {
    fireEvent.click(create);
  });

  expect(screen.getByRole("alert")).toHaveTextContent("Another Club already has an Event called “Harbour Cup”. Choose another name.");
  expect(onPick).not.toHaveBeenCalled();
});
