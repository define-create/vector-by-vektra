/**
 * @jest-environment jsdom
 */

import {
  loadCourtCount,
  loadEvent,
  loadLayout,
  loadRecordingFor,
  loadRound,
  loadScheme,
  saveCourtCount,
  saveEvent,
  saveLayout,
  saveRecordingFor,
  saveRound,
  saveScheme,
} from "./device-prefs";
import type { Round } from "./round";

// Club Days run midnight to midnight, New York time (EDT in April: UTC-4).
const MORNING = new Date("2026-04-01T13:00:00.000Z"); // 9:00 AM, Apr 1
const LATE = new Date("2026-04-02T03:59:00.000Z"); // 11:59 PM, Apr 1
const NEXT_DAY = new Date("2026-04-02T04:01:00.000Z"); // 12:01 AM, Apr 2

beforeEach(() => window.localStorage.clear());

describe("the Event", () => {
  it("is kept for the rest of the Club Day", () => {
    saveEvent("Sat Social", MORNING);
    expect(loadEvent(LATE)).toBe("Sat Social");
  });

  it("keeps No Event as a choice", () => {
    saveEvent(null, MORNING);
    expect(loadEvent(LATE)).toBeNull();
  });

  it("is forgotten on the next Club Day", () => {
    saveEvent("Sat Social", MORNING);
    expect(loadEvent(NEXT_DAY)).toBeUndefined();
  });

  it("is undefined when nothing was chosen, or what's stored can't be read", () => {
    expect(loadEvent(MORNING)).toBeUndefined();
    window.localStorage.setItem("vector.enter.event", "not json");
    expect(loadEvent(MORNING)).toBeUndefined();
  });
});

describe("Recording for", () => {
  it("is kept for the Club Day only", () => {
    saveRecordingFor("others", MORNING);
    expect(loadRecordingFor(LATE)).toBe("others");
    expect(loadRecordingFor(NEXT_DAY)).toBeUndefined();
  });
});

describe("light or dark", () => {
  it("is dark until light is chosen, and then kept", () => {
    expect(loadScheme()).toBe("dark");
    saveScheme("light");
    expect(loadScheme()).toBe("light");
    saveScheme("dark");
    expect(loadScheme()).toBe("dark");
  });
});

describe("the layout", () => {
  it("is no pick until one is chosen, and then kept", () => {
    expect(loadLayout()).toBeNull();
    saveLayout("court");
    expect(loadLayout()).toBe("court");
    saveLayout("steps");
    expect(loadLayout()).toBe("steps");
    saveLayout("baseline");
    expect(loadLayout()).toBe("baseline");
    saveLayout("courts");
    expect(loadLayout()).toBe("courts");
  });

  it("reads a layout it doesn't know as no pick", () => {
    window.localStorage.setItem("vector.enter.layout", "sideways");
    expect(loadLayout()).toBeNull();
  });
});

describe("a Round's number of courts (#154)", () => {
  it("is kept for its Event for the rest of the Club Day, each Event its own", () => {
    saveCourtCount("Sat Social", 3, MORNING);
    saveCourtCount("Tuesday Ladder", 2, MORNING);
    saveCourtCount(null, 1, MORNING);
    expect(loadCourtCount("Sat Social", LATE)).toBe(3);
    expect(loadCourtCount("Tuesday Ladder", LATE)).toBe(2);
    expect(loadCourtCount(null, LATE)).toBe(1);
  });

  it("is undefined for an Event with none kept, on the next Club Day, or when what's stored can't be read", () => {
    saveCourtCount("Sat Social", 3, MORNING);
    expect(loadCourtCount("Spring Open", LATE)).toBeUndefined();
    expect(loadCourtCount("Sat Social", NEXT_DAY)).toBeUndefined();
    window.localStorage.setItem("vector.enter.courts", "{not json");
    expect(loadCourtCount("Sat Social", LATE)).toBeUndefined();
  });
});

describe("a Round on Courts (#155)", () => {
  const p = (name: string) => ({ kind: "player" as const, id: `id-${name}`, name });
  const court = (...names: string[]) => ({ recordingFor: "others" as const, slots: names.map(p) as Round["courts"][0]["slots"], scores: [null, null] as [null, null] });
  const ROUND_TWO: Round = {
    number: 2,
    courts: [court("Jo Park", "Ash Dunn", "Lee Ortiz", "Bo Chen")],
    fill: {
      way: "winners",
      sittingOut: [p("Eli Fox")],
      before: [{ ...court("Jo Park", "Lee Ortiz", "Ash Dunn", "Bo Chen"), scores: [11, 7] }],
      satOutBefore: [],
      satOut: { "id:id-Eli Fox": 1 },
    },
  };

  it("is kept as it stands, number, courts and who sat out, for its Event for the rest of the Club Day", () => {
    saveRound("Sat Social", ROUND_TWO, MORNING);
    saveRound(null, { ...ROUND_TWO, number: 5 }, MORNING);
    expect(loadRound("Sat Social", LATE)).toEqual(ROUND_TWO);
    expect(loadRound(null, LATE)?.number).toBe(5);
    // However the server spells the Event after a save.
    expect(loadRound("sat social", LATE)).toEqual(ROUND_TWO);
  });

  it("starts again on a new Club Day, and isn't there for another Event or when what's stored can't be read", () => {
    saveRound("Sat Social", ROUND_TWO, MORNING);
    expect(loadRound("Spring Open", LATE)).toBeUndefined();
    expect(loadRound("Sat Social", NEXT_DAY)).toBeUndefined();
    window.localStorage.setItem("vector.enter.round", JSON.stringify({ day: "2026-04-01", value: { "Sat Social": { number: 2, courts: "?" } } }));
    expect(loadRound("Sat Social", LATE)).toBeUndefined();
    window.localStorage.setItem("vector.enter.round", "{not json");
    expect(loadRound("Sat Social", LATE)).toBeUndefined();
  });
});
