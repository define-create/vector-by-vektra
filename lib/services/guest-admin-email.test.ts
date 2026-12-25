/**
 * @jest-environment node
 *
 * When Home asks a Guest Admin to add their email (#84): from the first Club
 * Day after the one their Club was made on. Made-up names only.
 */

import { guestAdminEmailAsk } from "./guest-admin-email";

const MADE = new Date("2026-12-24T23:30:00Z"); // 6:30 pm on Dec 24 in New York

function db({ guest = true, admin = true, timeZone = "America/New_York" } = {}) {
  return {
    user: { findUnique: jest.fn(async () => ({ guestSince: guest ? new Date("2026-12-24T20:00:00Z") : null })) },
    clubRole: { count: jest.fn(async () => (admin ? 1 : 0)) },
    club: { findUnique: jest.fn(async () => ({ id: "club-alex", name: "Harbour Paddlers", createdAt: MADE, timeZone })) },
  };
}

it("asks a Guest Admin on a later Club Day than the Club was made on", async () => {
  const later = new Date("2026-12-25T15:00:00Z"); // Dec 25 in New York
  expect(await guestAdminEmailAsk(db() as never, "u-alex", "club-alex", later)).toEqual({
    clubId: "club-alex",
    clubName: "Harbour Paddlers",
  });
});

it("doesn't ask on the Club Day the Club was made, even after midnight UTC", async () => {
  const sameDay = new Date("2026-12-25T03:00:00Z"); // 10 pm on Dec 24 in New York
  expect(await guestAdminEmailAsk(db() as never, "u-alex", "club-alex", sameDay)).toBeNull();
});

it("counts Club Days in the Club's own time zone", async () => {
  // Made at 8:30 am Dec 25 in Tokyo. 2 pm UTC is 11 pm the same day there,
  // but already Dec 25 in New York, a Club Day after Dec 24.
  const sameDay = new Date("2026-12-25T14:00:00Z");
  expect(await guestAdminEmailAsk(db({ timeZone: "Asia/Tokyo" }) as never, "u-alex", "club-alex", sameDay)).toBeNull();
});

it.each([
  ["an Account with an email", { guest: false }],
  ["a Guest who isn't an Admin", { admin: false }],
])("doesn't ask %s", async (_who, opts) => {
  const later = new Date("2026-12-27T15:00:00Z");
  expect(await guestAdminEmailAsk(db(opts) as never, "u-alex", "club-alex", later)).toBeNull();
});
