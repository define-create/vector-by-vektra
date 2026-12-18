import { duplicateWarningText } from "./duplicate-warning";

// 7 pm on Tue Mar 31 in New York.
const NOW = new Date("2026-03-31T23:00:00.000Z");

const earlier = (over: Partial<Parameters<typeof duplicateWarningText>[0]> = {}) => ({
  id: "m1",
  matchDate: "2026-03-31T12:00:00.000Z", // 8 am Mar 31 in New York
  event: null,
  recordedBy: "Emery",
  recordedByYou: false,
  ...over,
});

describe("duplicateWarningText", () => {
  it("names the other Recorder and the time today", () => {
    expect(duplicateWarningText(earlier(), NOW)).toBe("Emery already recorded this Match today at 8:00 AM.");
  });

  it("says 'You' for the Recorder's own earlier Match", () => {
    expect(duplicateWarningText(earlier({ recordedByYou: true, recordedBy: "Avery" }), NOW)).toBe(
      "You already recorded this Match today at 8:00 AM.",
    );
  });

  it("names the Event", () => {
    expect(duplicateWarningText(earlier({ event: "Tuesday Ladder" }), NOW)).toBe(
      "Emery already recorded this Match today at 8:00 AM, under Tuesday Ladder.",
    );
  });

  it("says 'yesterday' for the previous Club Day", () => {
    // 9:30 pm Mar 30 in New York, already Mar 31 in UTC.
    expect(duplicateWarningText(earlier({ matchDate: "2026-03-31T01:30:00.000Z" }), NOW)).toBe(
      "Emery already recorded this Match yesterday at 9:30 PM.",
    );
  });

  it("gives the date for an older Match", () => {
    expect(
      duplicateWarningText(earlier({ matchDate: "2026-03-26T23:00:00.000Z", event: "Tuesday Ladder" }), NOW),
    ).toBe("Emery already recorded this Match on Thu, Mar 26 at 7:00 PM, under Tuesday Ladder.");
  });
});
