/**
 * @jest-environment jsdom
 */

import {
  loadEvent,
  loadLayout,
  loadRecordingFor,
  loadScheme,
  saveEvent,
  saveLayout,
  saveRecordingFor,
  saveScheme,
} from "./device-prefs";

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
