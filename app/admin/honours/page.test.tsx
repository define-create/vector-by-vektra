/**
 * The Admin screen for Honours (#90): give a Member an Honour, with a name and
 * an optional description, see the Honours given in the Club, and take one
 * back. Every name is made up.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import AdminHonoursPage from "./page";

type Honour = { id: string; playerId: string; playerName: string; name: string; description: string | null; givenAt: string };
let honours: Honour[];
const members = [
  { id: "p-alex", displayName: "Alex" },
  { id: "p-blake", displayName: "Blake" },
];
const fetchMock = jest.fn();

beforeEach(() => {
  honours = [{ id: "g-1", playerId: "p-alex", playerName: "Alex", name: "Iron wall", description: null, givenAt: "2026-12-20T15:00:00Z" }];
  fetchMock.mockReset().mockImplementation(async (url: string, init?: RequestInit) => {
    if (!init) return { ok: true, json: async () => ({ members, honours }) };
    const body = JSON.parse(String(init.body)) as Record<string, string>;
    if (url === "/api/admin/honours") {
      honours = [{ id: "g-2", playerId: body.playerId!, playerName: "Blake", name: body.name!, description: body.description ?? null, givenAt: "2026-12-25T15:00:00Z" }, ...honours];
      return { ok: true, status: 201, json: async () => ({ ok: true }) };
    }
    honours = honours.filter((h) => !url.endsWith(h.id));
    return { ok: true, json: async () => ({ ok: true }) };
  });
  global.fetch = fetchMock as unknown as typeof fetch;
});

const given = () => screen.getByRole("list", { name: "Honours given" });

it("lists the Honours given in the Club", async () => {
  render(<AdminHonoursPage />);

  expect(await within(given()).findByText("Iron wall")).toBeInTheDocument();
  expect(within(given()).getByText("Alex")).toBeInTheDocument();
});

it("gives a Member an Honour with a description", async () => {
  render(<AdminHonoursPage />);
  await screen.findByRole("option", { name: "Blake" });

  fireEvent.change(screen.getByLabelText("Member"), { target: { value: "p-blake" } });
  fireEvent.change(screen.getByLabelText("Honour"), { target: { value: "Most improved" } });
  fireEvent.change(screen.getByLabelText("Description (optional)"), { target: { value: "Autumn ladder" } });
  fireEvent.click(screen.getByRole("button", { name: "Give Honour" }));

  expect(await screen.findByRole("status")).toHaveTextContent("Blake was given Most improved.");
  expect(JSON.parse(String(fetchMock.mock.calls.find(([, init]) => init)![1].body))).toEqual({
    playerId: "p-blake", name: "Most improved", description: "Autumn ladder",
  });
  expect(within(given()).getByText("Most improved")).toBeInTheDocument();
  expect(within(given()).getByText("Autumn ladder")).toBeInTheDocument();
});

it("won't give one without a Member and a name", async () => {
  render(<AdminHonoursPage />);
  await screen.findByRole("option", { name: "Blake" });

  expect(screen.getByRole("button", { name: "Give Honour" })).toBeDisabled();
  fireEvent.change(screen.getByLabelText("Member"), { target: { value: "p-blake" } });
  expect(screen.getByRole("button", { name: "Give Honour" })).toBeDisabled();
});

it("takes an Honour back", async () => {
  render(<AdminHonoursPage />);
  fireEvent.click(await screen.findByRole("button", { name: "Take back Iron wall from Alex" }));

  expect(await screen.findByRole("status")).toHaveTextContent("Iron wall was taken back from Alex.");
  await waitFor(() => expect(within(given()).queryByText("Iron wall")).not.toBeInTheDocument());
});

it("says why one couldn't be given", async () => {
  render(<AdminHonoursPage />);
  await screen.findByRole("option", { name: "Blake" });
  fetchMock.mockImplementationOnce(async () => ({
    ok: false, status: 403, json: async () => ({ error: "email_needed", message: "Add your email on your Profile first: giving Honours needs one." }),
  }));

  fireEvent.change(screen.getByLabelText("Member"), { target: { value: "p-blake" } });
  fireEvent.change(screen.getByLabelText("Honour"), { target: { value: "Most improved" } });
  fireEvent.click(screen.getByRole("button", { name: "Give Honour" }));

  expect(await screen.findByRole("alert")).toHaveTextContent("Add your email on your Profile first");
});
