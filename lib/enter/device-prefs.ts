/**
 * Choices the Enter Match screen keeps on the device (spec #15):
 * - the Event and Recording for, for the Club Day: on a new Club Day the
 *   defaults apply again;
 * - light or dark, and the Steps or Tray layout, until changed;
 * - whether this phone's Guest was offered to add an email (#63), and asked
 *   again on Home as a Club's Admin (#84).
 *
 * Storage can be missing or full (private browsing): reads fall back to the
 * default and writes are dropped.
 */

import { clubDayKey } from "@/lib/time/club-day";
import type { RecordingFor } from "@/lib/enter/draft";

export type Scheme = "dark" | "light";
export type Layout = "steps" | "tray";

const EVENT_KEY = "vector.enter.event";
const RECORDING_FOR_KEY = "vector.enter.recordingFor";
const SCHEME_KEY = "vector.enter.scheme";
const LAYOUT_KEY = "vector.enter.layout";
const ADD_EMAIL_OFFERED_KEY = "vector.enter.addEmailOffered";
const ADMIN_EMAIL_ASKED_KEY = "vector.home.adminEmailAsked."; // + the Club's id

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Not kept: the screen still works for this visit.
  }
}

/** A value saved with the Club Day it was chosen on, or undefined if it's from another day. */
function readForToday<T>(key: string, now: Date, isValid: (v: unknown) => v is T): T | undefined {
  const raw = read(key);
  if (!raw) return undefined;
  try {
    const saved = JSON.parse(raw) as { day?: unknown; value?: unknown };
    if (saved.day !== clubDayKey(now) || !isValid(saved.value)) return undefined;
    return saved.value;
  } catch {
    return undefined;
  }
}

function writeForToday(key: string, value: unknown, now: Date) {
  write(key, JSON.stringify({ day: clubDayKey(now), value }));
}

const isEvent = (v: unknown): v is string | null => v === null || (typeof v === "string" && v.trim() !== "");
const isRecordingFor = (v: unknown): v is RecordingFor => v === "me" || v === "others";

/** Today's Event: a name, null for No Event, or undefined when none was chosen today. */
export function loadEvent(now = new Date()): string | null | undefined {
  return readForToday(EVENT_KEY, now, isEvent);
}

export function saveEvent(event: string | null, now = new Date()) {
  writeForToday(EVENT_KEY, event, now);
}

/** Goes back to the default Event, as on a new Club Day. */
export function forgetEvent() {
  try {
    window.localStorage.removeItem(EVENT_KEY);
  } catch {
    // Nothing was kept.
  }
}

/** Today's Recording for, or undefined when none was chosen today. */
export function loadRecordingFor(now = new Date()): RecordingFor | undefined {
  return readForToday(RECORDING_FOR_KEY, now, isRecordingFor);
}

export function saveRecordingFor(value: RecordingFor, now = new Date()) {
  writeForToday(RECORDING_FOR_KEY, value, now);
}

/** Dark unless light was chosen. */
export function loadScheme(): Scheme {
  return read(SCHEME_KEY) === "light" ? "light" : "dark";
}

export function saveScheme(scheme: Scheme) {
  write(SCHEME_KEY, scheme);
}

/** Steps unless Tray was chosen. */
export function loadLayout(): Layout {
  return read(LAYOUT_KEY) === "tray" ? "tray" : "steps";
}

export function saveLayout(layout: Layout) {
  write(LAYOUT_KEY, layout);
}

/** Whether a Guest on this phone was already offered to add an email, after its first Match (#63). */
export function wasAddEmailOffered(): boolean {
  return read(ADD_EMAIL_OFFERED_KEY) === "1";
}

export function noteAddEmailOffered() {
  write(ADD_EMAIL_OFFERED_KEY, "1");
}

/** Whether Home already asked this phone's Guest, as the Club's Admin, to add an email (#84). */
export function wasAdminEmailAsked(clubId: string): boolean {
  return read(ADMIN_EMAIL_ASKED_KEY + clubId) === "1";
}

export function noteAdminEmailAsked(clubId: string) {
  write(ADMIN_EMAIL_ASKED_KEY + clubId, "1");
}
