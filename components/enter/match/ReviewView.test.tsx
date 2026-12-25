/**
 * @jest-environment jsdom
 */

/**
 * A typed round whose new name fits more than one of the open Club's Unclaimed
 * Players (#80): the server refuses it and the Match's card asks "Which
 * <name>?". Every name is made up.
 */

import "@testing-library/jest-dom";
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import ReviewView from "./ReviewView";
import type { Reading } from "./TypeView";

const is = (player: object) => ({ written: "", player, unsure: false, guesses: [] });

const READING: Reading = {
  recorder: { playerId: "p1", name: "Avery", canRecordForOthers: false },
  matches: [
    {
      names: [
        is({ kind: "me", name: "Avery" }),
        is({ kind: "player", id: "p2", name: "Blake" }),
        is({ kind: "player", id: "p3", name: "Casey" }),
        is({ kind: "new", name: "Emery" }),
      ],
      scores: [11, 7],
    },
  ] as Reading["matches"],
};

beforeEach(() => {
  global.fetch = jest.fn(async (url: RequestInfo | URL) => {
    if (String(url) === "/api/matches") {
      return {
        ok: false,
        status: 422,
        json: async () => ({
          error: "invalid_matches",
          message: "Which Emery? More than one Player in this Club has that name: choose one",
          problems: [{ index: 0, problem: "which_player", name: "Emery" }],
        }),
      };
    }
    return { ok: true, status: 200, json: async () => ({ duplicates: [] }) };
  }) as never;
});

it("asks which Player a new name means when the Club has several, on the Match's card", async () => {
  render(
    <ReviewView
      reading={READING}
      text="me & blake beat casey & emery 11-7"
      event={null}
      choices={{ roster: [], recent: [] }}
      onEvent={jest.fn()}
      onLeave={jest.fn()}
      onSaved={jest.fn()}
    />,
  );
  await act(async () => {});

  const submit = screen.getAllByRole("button").find((b) => /^(Submit|Save)/.test(b.textContent ?? ""))!;
  await act(async () => {
    fireEvent.click(submit);
  });

  expect(screen.getByText("Which Emery? More than one Player in this Club has that name: choose one")).toBeInTheDocument();
});
