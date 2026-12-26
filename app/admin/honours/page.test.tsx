/**
 * The Admin screen for Honours (#90): give a Member an Honour chosen from
 * Vector's list, with an optional note, see the Honours given in the Club,
 * and take one back. Choosing a one-holder Honour says who it moves from.
 * Every name is made up.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import AdminHonoursPage from "./page";

type Given = { id: string; badgeId: string; playerId: string; playerName: string; name: string; note: string | null; givenAt: string };
let honours: Given[];
const members = [
  { id: "p-alex", displayName: "Alex" },
  { id: "p-blake", displayName: "Blake" },
];
const list = [
  { id: "honour_club_champion", name: "Club Champion", description: "Won the Club's own championship.", oneHolder: true },
  { id: "honour_most_improved", name: "Most Improved", description: "The biggest step up, as the Club sees it.", oneHolder: false },
];
const fetchMock = jest.fn();

beforeEach(() => {
  honours = [{ id: "g-1", badgeId: "honour_club_champion", playerId: "p-alex", playerName: "Alex", name: "Club Champion", note: null, givenAt: "2026-12-20T15:00:00Z" }];
  fetchMock.mockReset().mockImplementation(async (url: string, init?: RequestInit) => {
    if (!init) return { ok: true, json: async () => ({ members, list, honours }) };
    const body = JSON.parse(String(init.body)) as Record<string, string>;
    if (url === "/api/admin/honours") {
      const name = list.find((h) => h.id === body.badgeId)!.name;
      honours = [{ id: "g-2", badgeId: body.badgeId!, playerId: body.playerId!, playerName: "Blake", name, note: body.note ?? null, givenAt: "2026-12-25T15:00:00Z" }, ...honours];
      return { ok: true, status: 201, json: async () => ({ ok: true }) };
    }
    honours = honours.filter((h) => !url.endsWith(h.id));
    return { ok: true, json: async () => ({ ok: true }) };
  });
  global.fetch = fetchMock as unknown as typeof fetch;
});

const given = () => screen.getByRole("list", { name: "Honours given" });
const choose = (label: string | RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

it("lists the Honours given in the Club", async () => {
  render(<AdminHonoursPage />);

  expect(await within(given()).findByText("Club Champion")).toBeInTheDocument();
  expect(within(given()).getByText("Alex")).toBeInTheDocument();
  expect(within(given()).getByRole("img", { name: "Club Champion" })).toBeInTheDocument();
});

it("offers only Honours on the list", async () => {
  render(<AdminHonoursPage />);
  await screen.findByRole("option", { name: "Blake" });

  const options = within(screen.getByLabelText("Honour")).getAllByRole("option").map((o) => o.textContent);
  expect(options).toEqual(["Choose an Honour…", "Club Champion", "Most Improved"]);
});

it("gives a Member an Honour with a note, and says what it means", async () => {
  render(<AdminHonoursPage />);
  await screen.findByRole("option", { name: "Blake" });

  choose("Member", "p-blake");
  choose("Honour", "honour_most_improved");
  expect(screen.getByText("The biggest step up, as the Club sees it.")).toBeInTheDocument();
  choose(/^Note \(optional\)/, "Autumn ladder");
  fireEvent.click(screen.getByRole("button", { name: "Give Honour" }));

  expect(await screen.findByRole("status")).toHaveTextContent("Blake was given Most Improved.");
  expect(JSON.parse(String(fetchMock.mock.calls.find(([, init]) => init)![1].body))).toEqual({
    playerId: "p-blake", badgeId: "honour_most_improved", note: "Autumn ladder",
  });
  expect(within(given()).getByText("Most Improved")).toBeInTheDocument();
  expect(within(given()).getByText("Autumn ladder")).toBeInTheDocument();
});

it("says a one-holder Honour moves from whoever holds it", async () => {
  render(<AdminHonoursPage />);
  await screen.findByRole("option", { name: "Blake" });

  choose("Member", "p-blake");
  choose("Honour", "honour_club_champion");

  expect(screen.getByText(/One Player holds it at a time\. Giving it takes it back from Alex\./)).toBeInTheDocument();
});

it("won't give one without a Member and an Honour", async () => {
  render(<AdminHonoursPage />);
  await screen.findByRole("option", { name: "Blake" });

  expect(screen.getByRole("button", { name: "Give Honour" })).toBeDisabled();
  choose("Member", "p-blake");
  expect(screen.getByRole("button", { name: "Give Honour" })).toBeDisabled();
});

it("takes an Honour back", async () => {
  render(<AdminHonoursPage />);
  fireEvent.click(await screen.findByRole("button", { name: "Take back Club Champion from Alex" }));

  expect(await screen.findByRole("status")).toHaveTextContent("Club Champion was taken back from Alex.");
  await waitFor(() => expect(within(given()).queryByText("Club Champion")).not.toBeInTheDocument());
});

it("says why one couldn't be given", async () => {
  render(<AdminHonoursPage />);
  await screen.findByRole("option", { name: "Blake" });
  fetchMock.mockImplementationOnce(async () => ({
    ok: false, status: 409, json: async () => ({ error: "They already hold that Honour." }),
  }));

  choose("Member", "p-blake");
  choose("Honour", "honour_most_improved");
  fireEvent.click(screen.getByRole("button", { name: "Give Honour" }));

  expect(await screen.findByRole("alert")).toHaveTextContent("They already hold that Honour.");
});
