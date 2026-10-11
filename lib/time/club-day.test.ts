import { startOfClubDay, CLUB_TIME_ZONE } from "./club-day";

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
