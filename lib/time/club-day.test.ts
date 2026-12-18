import { clubDayLabel, clubMomentLabel, clubShortDate, startOfClubDay, startOfClubDayBefore, startOfNextClubDay, clubDayKey, CLUB_TIME_ZONE } from "./club-day";

const midnight = (iso: string) => startOfClubDay(new Date(iso)).toISOString();

describe("startOfClubDay", () => {
  it("uses New York time", () => {
    expect(CLUB_TIME_ZONE).toBe("America/New_York");
  });

  it("returns the same day's midnight for a 9 pm New York game", () => {
    expect(midnight("2026-10-11T21:00:00-04:00")).toBe("2026-10-11T04:00:00.000Z");
  });

  it("stays on the New York day when UTC has already moved to the next day", () => {
    // 01:00 UTC on Oct 12 is still 9 pm on Oct 11 in New York.
    expect(midnight("2026-10-12T01:00:00Z")).toBe("2026-10-11T04:00:00.000Z");
  });

  it("returns midnight itself at exactly midnight", () => {
    expect(midnight("2026-10-11T04:00:00Z")).toBe("2026-10-11T04:00:00.000Z");
  });

  it("returns the previous day's midnight one millisecond before midnight", () => {
    expect(midnight("2026-10-11T03:59:59.999Z")).toBe("2026-10-10T04:00:00.000Z");
  });

  it("handles the day the clocks go forward (midnight was still winter time)", () => {
    expect(midnight("2026-03-08T12:00:00-04:00")).toBe("2026-03-08T05:00:00.000Z");
  });

  it("handles the day the clocks go back (midnight was still summer time)", () => {
    expect(midnight("2026-11-01T12:00:00-05:00")).toBe("2026-11-01T04:00:00.000Z");
  });

  it("uses winter time in December", () => {
    expect(midnight("2026-12-15T23:30:00-05:00")).toBe("2026-12-15T05:00:00.000Z");
  });
});

describe("clubDayKey", () => {
  it("names the New York date of a 9 pm game, not the UTC date", () => {
    // 01:30 UTC on Oct 12 is 9:30 pm on Oct 11 in New York.
    expect(clubDayKey(new Date("2026-10-12T01:30:00Z"))).toBe("2026-10-11");
  });

  it("moves to the next day at club midnight", () => {
    expect(clubDayKey(new Date("2026-10-11T03:59:59.999Z"))).toBe("2026-10-10");
    expect(clubDayKey(new Date("2026-10-11T04:00:00Z"))).toBe("2026-10-11");
  });
});

describe("startOfNextClubDay", () => {
  const next = (iso: string) => startOfNextClubDay(new Date(iso)).toISOString();

  it("returns the next club midnight for a 9 pm game", () => {
    expect(next("2026-10-12T01:30:00Z")).toBe("2026-10-12T04:00:00.000Z");
  });

  it("is 23 hours after midnight on the day the clocks go forward", () => {
    expect(next("2026-03-08T12:00:00-04:00")).toBe("2026-03-09T04:00:00.000Z");
  });

  it("is 25 hours after midnight on the day the clocks go back", () => {
    expect(next("2026-11-01T12:00:00-05:00")).toBe("2026-11-02T05:00:00.000Z");
  });
});

describe("startOfClubDayBefore", () => {
  const before = (iso: string, days: number) => startOfClubDayBefore(new Date(iso), days).toISOString();

  it("is the club midnight that many days earlier, whatever the time of day", () => {
    expect(before("2026-12-18T05:00:00Z", 7)).toBe("2026-12-11T05:00:00.000Z");
    expect(before("2026-12-19T04:59:59Z", 7)).toBe("2026-12-11T05:00:00.000Z");
  });

  it("lands on the right day across both clock changes", () => {
    expect(before("2026-03-10T04:30:00Z", 7)).toBe("2026-03-03T05:00:00.000Z");
    expect(before("2026-11-03T05:30:00Z", 7)).toBe("2026-10-27T04:00:00.000Z");
  });
});

describe("clubMomentLabel and clubShortDate", () => {
  const now = new Date("2026-12-19T02:00:00.000Z"); // 9 pm on Friday, Dec 18 in New York

  it("gives the club's day and time", () => {
    expect(clubMomentLabel(new Date("2026-12-19T01:37:00Z"), now)).toBe("today at 8:37 PM");
    expect(clubMomentLabel(new Date("2026-12-12T18:05:00Z"), now)).toBe("on Sat, Dec 12 at 1:05 PM");
    expect(clubShortDate(new Date("2026-12-19T01:37:00Z"))).toBe("Dec 18");
  });
});

describe("clubDayLabel", () => {
  const now = new Date("2026-12-19T02:00:00.000Z"); // 9 pm on Friday, Dec 18 in New York

  it.each([
    ["today", "2026-12-18T05:00:00.000Z"],
    ["yesterday", "2026-12-18T04:59:00.000Z"],
    ["Sat, Dec 12", "2026-12-12T18:00:00.000Z"],
  ])("says %s", (label, instant) => {
    expect(clubDayLabel(new Date(instant), now)).toBe(label);
  });
});
