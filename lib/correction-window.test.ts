import { correctionWindowEnd, isCorrectionWindowOpen } from "./correction-window";

describe("correctionWindowEnd", () => {
  it("is the club midnight that ends the day the Match was recorded", () => {
    // 2 pm Mar 31 in New York.
    expect(correctionWindowEnd(new Date("2026-03-31T18:00:00.000Z")).toISOString()).toBe(
      "2026-04-01T04:00:00.000Z",
    );
  });

  it("follows the New York day for a Match recorded late in the evening", () => {
    // 11:30 pm Mar 31 in New York, already Apr 1 in UTC.
    expect(correctionWindowEnd(new Date("2026-04-01T03:30:00.000Z")).toISOString()).toBe(
      "2026-04-01T04:00:00.000Z",
    );
  });
});

describe("isCorrectionWindowOpen", () => {
  const recorded = new Date("2026-03-31T18:00:00.000Z");

  it("is open hours after recording, before club midnight", () => {
    expect(isCorrectionWindowOpen(recorded, new Date("2026-04-01T03:59:59.000Z"))).toBe(true);
  });

  it("is closed at club midnight", () => {
    expect(isCorrectionWindowOpen(recorded, new Date("2026-04-01T04:00:00.000Z"))).toBe(false);
  });
});
