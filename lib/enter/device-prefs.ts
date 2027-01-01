/**
 * Choices the Enter Match screen keeps on the device (spec #15):
 * - the Event and Recording for, for the Club Day: on a new Club Day the
 *   defaults apply again;
 * - light or dark, and the layout picked (#147), until changed;
 * - a Round's number of courts on Courts (#154), and the Round as it stands (#155), for each
 *   Event, for the Club Day: on a new Club Day, Round 1 again;
 * - whether this phone's Guest was offered to add an email (#63), and, as a
 *   Club's Admin, asked on sharing its link and on Home (#84).
 *
 * Storage can be missing or full (private browsing): reads fall back to the
 * default and writes are dropped.
 */

import { nameKey } from "@/lib/name-key";
import { clubDayKey } from "@/lib/time/club-day";
import type { RecordingFor } from "@/lib/enter/draft";
import { isRound, type Round } from "@/lib/enter/round";

export type Scheme = "dark" | "light";
/** Enter Match's layouts, in the picker's order: a new layout is a value here and its card in the picker (#147). */
export const LAYOUT_VALUES = ["steps", "tray", "court", "baseline", "courts"] as const;
export type Layout = (typeof LAYOUT_VALUES)[number];

const EVENT_KEY = "vector.enter.event";
const RECORDING_FOR_KEY = "vector.enter.recordingFor";
const SCHEME_KEY = "vector.enter.scheme";
const LAYOUT_KEY = "vector.enter.layout";
const COURTS_KEY = "vector.enter.courts";
const ROUND_KEY = "vector.enter.round";
const ADD_EMAIL_OFFERED_KEY = "vector.enter.addEmailOffered";
const SLIDES_SEEN_KEY = "vector.enter.slidesSeen";
const ADMIN_EMAIL_ASKED_KEY = { home: "vector.home.adminEmailAsked.", share: "vector.joinLink.adminEmailAsked." };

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

/** The layout picked, or null when none was, or one this version doesn't know: the screen picks the start (#151). */
export function loadLayout(): Layout | null {
  const kept = read(LAYOUT_KEY);
  return LAYOUT_VALUES.find((l) => l === kept) ?? null;
}

export function saveLayout(layout: Layout) {
  write(LAYOUT_KEY, layout);
}

/** Each Event's number of courts, keyed by its name however it's spelled ("" for No Event). */
type CourtCounts = Record<string, number>;
const isCourtCounts = (v: unknown): v is CourtCounts =>
  typeof v === "object" && v !== null && Object.values(v).every((n) => Number.isInteger(n) && n >= 1);
const courtsKey = (event: string | null) => (event === null ? "" : nameKey(event));

/** The number of courts chosen today for a Round under this Event, or undefined when none was (#154). */
export function loadCourtCount(event: string | null, now = new Date()): number | undefined {
  return readForToday(COURTS_KEY, now, isCourtCounts)?.[courtsKey(event)];
}

export function saveCourtCount(event: string | null, count: number, now = new Date()) {
  writeForToday(COURTS_KEY, { ...readForToday(COURTS_KEY, now, isCourtCounts), [courtsKey(event)]: count }, now);
}

type Rounds = Record<string, Round>;
const isRounds = (v: unknown): v is Rounds => typeof v === "object" && v !== null && Object.values(v).every(isRound);

/** Today's Round on Courts under this Event, as it stood: its number, courts and who sat out (#155). */
export function loadRound(event: string | null, now = new Date()): Round | undefined {
  return readForToday(ROUND_KEY, now, isRounds)?.[courtsKey(event)];
}

export function saveRound(event: string | null, round: Round, now = new Date()) {
  writeForToday(ROUND_KEY, { ...readForToday(ROUND_KEY, now, isRounds), [courtsKey(event)]: round }, now);
}

/** Whether a Guest on this phone was already offered to add an email, after its first Match (#63). */
export function wasAddEmailOffered(): boolean {
  return read(ADD_EMAIL_OFFERED_KEY) === "1";
}

export function noteAddEmailOffered() {
  write(ADD_EMAIL_OFFERED_KEY, "1");
}

/** Whether the slides at a New Player's first Done were shown on this phone (#102). */
export function wereSlidesSeen(): boolean {
  return read(SLIDES_SEEN_KEY) === "1";
}

export function noteSlidesSeen() {
  write(SLIDES_SEEN_KEY, "1");
}

/** Where a Guest Admin is asked to add an email (#84): each asks once per Club on a phone. */
export type AdminEmailAskPlace = keyof typeof ADMIN_EMAIL_ASKED_KEY;

/** Whether this phone's Guest, as the Club's Admin, was already asked there to add an email. */
export function wasAdminEmailAsked(place: AdminEmailAskPlace, clubId: string): boolean {
  return read(ADMIN_EMAIL_ASKED_KEY[place] + clubId) === "1";
}

export function noteAdminEmailAsked(place: AdminEmailAskPlace, clubId: string) {
  write(ADMIN_EMAIL_ASKED_KEY[place] + clubId, "1");
}
