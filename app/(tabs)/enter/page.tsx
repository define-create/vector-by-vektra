"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ComponentType } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import {
  blankDraft,
  clearScore,
  clearSlot,
  draftFromSaved,
  fillNext,
  fillSlot,
  isFinished,
  nameQuestion,
  nextPicks,
  nextScoreTeam,
  nextSlot,
  othersIn,
  resultLine,
  savedLine,
  scoreTeamFor,
  setScore,
  switchRecordingFor,
  targetSlot,
  teamNames,
  toBatchMatch,
  winner,
  type Draft,
  type DraftPlayer,
  type NextPick,
  type RecordingFor,
  type Team,
} from "@/lib/enter/draft";
import {
  allScored,
  blankRound,
  clearSpot,
  fillSpot,
  glowingSpot,
  isOnRound,
  isUntouched,
  moveToSpot,
  movesOnTap,
  playerAt,
  nextRound,
  refillRound,
  roundFromUndone,
  roundSavedLine,
  saveRoundLabel,
  scoreCourt,
  scoredCount,
  startingCourts,
  switchRoundRecordingFor,
  toRoundBatch,
  undoneIntoRound,
  whoIsPlaying,
  withCourtCount,
  type FillWay,
  type Round,
  type Spot,
} from "@/lib/enter/round";
import {
  forgetEvent,
  loadCourtCount,
  loadEvent,
  loadRound,
  noteAddEmailOffered,
  noteSlidesSeen,
  wasAddEmailOffered,
  wereSlidesSeen,
  loadLayout,
  loadRecordingFor,
  loadScheme,
  saveCourtCount,
  saveRound,
  saveEvent,
  saveLayout,
  saveRecordingFor,
  saveScheme,
  type Layout,
  type Scheme,
} from "@/lib/enter/device-prefs";
import { autoEventName } from "@/lib/auto-event-name";
import { clubDayKey, deviceTimeZone } from "@/lib/time/club-day";
import { duplicateWarningText, type EarlierMatchSummary } from "@/lib/duplicate-warning";
import OneTapScore from "@/components/enter/match/OneTapScore";
import ScorePad from "@/components/enter/match/ScorePad";
import FinishedMatch from "@/components/enter/match/FinishedMatch";
import { OpenNameField } from "@/components/enter/match/PlayerSearch";
import PlayerSearchSheet from "@/components/enter/match/PlayerSearchSheet";
import EventSheet from "@/components/enter/match/EventSheet";
import TypeView, { type Reading } from "@/components/enter/match/TypeView";
import ReviewView, { type SavedBatch, type StartedClub } from "@/components/enter/match/ReviewView";
import type { NewPlayer } from "@/lib/services/match-batch";
import type { UndoneMatch } from "@/lib/services/undo";
import InviteButton from "@/components/players/InviteButton";
import type { Choices } from "@/components/enter/match/PlayerPicker";
import TrayView from "@/components/enter/match/TrayView";
import CourtView from "@/components/enter/match/CourtView";
import BaselineView from "@/components/enter/match/BaselineView";
import CourtsView from "@/components/enter/match/CourtsView";
import CourtsRound, { type Moved } from "@/components/enter/match/CourtsRound";
import type { RosterPlayer } from "@/lib/services/roster";
import { nameKey } from "@/lib/name-key";
import CourtScoreSheet from "@/components/enter/match/CourtScoreSheet";
import AddEmailSheet from "@/components/enter/match/AddEmailSheet";
import SavedJoinLink from "@/components/enter/match/SavedJoinLink";
import FirstSlides, { slidesTitleFor } from "@/components/enter/match/FirstSlides";
import TodaySheet from "@/components/enter/match/TodaySheet";
import LayoutSheet from "@/components/enter/match/LayoutSheet";
import { NextMatch, SavedNote, SavedStatus, noteGivesInvites } from "@/components/enter/match/AfterSave";
import type { CourtDrawingProps } from "@/components/enter/match/court-parts";
import { Question, RecordingForLine, SummaryLine, TopLine } from "@/components/enter/match/EnterLines";
import { useEventLists, useRecentPlayers, type RecentPlayer } from "@/components/enter/match/use-enter-lists";
import {
  CheckIcon,
  NameTile,
  RosterLink,
  SearchTile,
  ghostButton,
  offButton,
  primaryButton,
  textLink,
  warnBox,
} from "@/components/enter/match/ui";

// ---------------------------------------------------------------------------
// Enter Match (spec #15, "The Enter Match screen"; the reference is the
// prototype on branch prototype/enter-match-v2), in one of the layouts the
// Recorder switches between at any time without losing what's filled in:
// Steps, one question per screen under a summary line that builds the Match;
// Tray, the Match card on top with names and scores in a bottom panel; or
// Court, the Match on a court from above (#151); or Baseline, the same court
// seen from your baseline (#152); or Courts, lying across the phone (#153).
// Then the finished Match as two large blocks, or in the court layouts, on the
// court. It saves through POST /api/matches as a batch of one, and the screen
// stays, with the Saved note and the next Match in one tap at its top (#150); a
// few cases still show Saved. On Courts, a Scorekeeper or Admin gets every
// court of a Round instead, saved together as one batch (#154).
//
// Or Type (#41): a whole round typed, one Match per line, read into Match cards
// that are checked and submitted together.
// ---------------------------------------------------------------------------

interface Saved extends SavedBatch {
  /** Typed and reviewed, so "Record more" goes back to typing. */
  typed: boolean;
}

/** Court, Baseline and Courts: the same steps on a court drawn from above, from your baseline or across the phone. */
const COURT_DRAWINGS: Partial<Record<Layout, ComponentType<CourtDrawingProps>>> = {
  court: CourtView,
  baseline: BaselineView,
  courts: CourtsView,
};

/** A Match, or a Round, just saved: for the Saved note, and after a Match, Next Match? (#150, #154). */
type JustSaved = {
  /** The Saved note's words. */
  words: string;
  /** What its Undo button names: the result, or the Round. */
  undoName: string;
  /** For Undo; empty when the save didn't say which. */
  matchIds: string[];
  newPlayers: NewPlayer[];
} & (
  | { kind: "match"; picks: NextPick[] }
  /** The next Round is on the screen instead of Next Match?; `round`, as it was saved, is put back on Undo. */
  | { kind: "round"; round: Round }
);

/** The same Event however it's spelled, or both No Event; undefined is none yet. */
const sameEvent = (a: string | null | undefined, b: string | null | undefined) =>
  a === b || (typeof a === "string" && typeof b === "string" && nameKey(a) === nameKey(b));

/** What POST /api/matches answers (app/api/matches/route.ts). */
interface BatchAnswer {
  error?: string;
  message?: string;
  duplicates?: { index: number; existing?: EarlierMatchSummary & { id: string } }[];
  event?: string | null;
  eventMatchesToday?: number | null;
  newPlayers?: NewPlayer[];
  clubStarted?: StartedClub | null;
  matchesToRating?: number;
  recorderFirstMatch?: boolean;
  matches?: { id: string }[];
}

export default function EnterPage() {
  const router = useRouter();
  const { data: session, status: sessionStatus, update: updateSession } = useSession();
  const sessionName = session?.user?.name?.trim() || undefined;
  const myName = sessionName ?? "Me";
  /** A Guest is offered to add an email: after its first Match, and at the Guest limit (#63). */
  const isGuest = session?.user?.guest === true;
  const [addingEmail, setAddingEmail] = useState(false);
  /** The gentle offer, on Saved after a Guest's first Match. */
  const [offerEmail, setOfferEmail] = useState(false);

  // Choices kept on the device, read once mounted (storage isn't there on the server).
  const [prefsLoaded, setPrefsLoaded] = useState(false);
  const [scheme, setScheme] = useState<Scheme>("dark");
  /** The layout kept on the phone; null when none was picked (#151). */
  const [keptLayout, setKeptLayout] = useState<Layout | null>(null);
  /** The Event chosen today: undefined until one is chosen, null for No Event. */
  const [chosenEvent, setChosenEvent] = useState<string | null | undefined>(undefined);

  /** The server's Event for a Club Day with none chosen yet: undefined until it answers. */
  const [defaultEvent, setDefaultEvent] = useState<string | null | undefined>(undefined);
  /** In no Club yet: this Match starts the Recorder's Club (#83). */
  const [firstMatch, setFirstMatch] = useState(false);
  /** The open Club's time zone, for the automatic Event's name; New York until the server says (#81). */
  const [clubTimeZone, setClubTimeZone] = useState<string | undefined>(undefined);
  /** The server's automatic Event name, numbered when another Club has it; built here until it answers. */
  const [serverAutomatic, setServerAutomatic] = useState<string | null>(null);
  /** Recent Players, and whether this Account may record for Others; null until loaded. */
  const { recent, fetchRecentPlayers } = useRecentPlayers();
  const canRecordForOthers = recent?.canRecordForOthers ?? false;
  /** The Roster last loaded, and the Event it belongs to. */
  /** How many Matches you recorded today under an Event, or No Event: offered to move when switching. */

  const [draft, setDraft] = useState<Draft>(() => blankDraft("me", myName));
  /** The Team whose score box was tapped last in Tray, until its score is in. */
  const [scoreFocus, setScoreFocus] = useState<Team | null>(null);
  /** "Past 11, or another score" was tapped: today's score pad, in place of the score in one tap (#148). */
  const [padOpen, setPadOpen] = useState(false);
  /** The Court's empty spot tapped last, or the name cleared last, until it's filled (#151). */
  const [spotFocus, setSpotFocus] = useState<number | null>(null);
  /** A Scorekeeper's or Admin's Round on Courts (#154): null until the Roster says how many courts. */
  const [round, setRound] = useState<Round | null>(null);
  /** The Event the Round is for: the phone keeps each Event's Round for the Club Day (#155). */
  const [roundEvent, setRoundEvent] = useState<string | null | undefined>(undefined);
  /** The Player moved last from another court, for the line under Sitting out, until the next change. */
  const [moved, setMoved] = useState<Moved | null>(null);
  /** The Round's empty spot tapped last, or the name cleared last, until it's filled. */
  const [roundSpot, setRoundSpot] = useState<Spot | null>(null);
  /** The Round's court whose score sheet is open. */
  const [scoringCourt, setScoringCourt] = useState<number | null>(null);

  const [view, setView] = useState<"entry" | "type" | "review" | "saved">("entry");
  /** The round as typed: kept until it's submitted, so a bad reading can be tried again. */
  const [typedText, setTypedText] = useState("");
  const [reading, setReading] = useState<Reading | null>(null);
  const [sheet, setSheet] = useState<"event" | "roster" | "search" | "today" | "layout" | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  /** The Guest limit refused the Match (#62). */
  const [limitHit, setLimitHit] = useState(false);
  /** The probable duplicates a save found, each with its words; null when there are none. */
  const [duplicate, setDuplicate] = useState<{ id: string; text: string }[] | null>(null);
  const [saved, setSaved] = useState<Saved | null>(null);
  /** The Saved note and Next Match? are up, until the next Match starts (#150). */
  const [justSaved, setJustSaved] = useState<JustSaved | null>(null);
  /** Settles once the session knows the Club this Match started, so its Join link can load (#101). */
  const [clubReady, setClubReady] = useState<Promise<unknown> | null>(null);
  /** The slides opened from Saved's Done (#102). */
  const [slidesOpen, setSlidesOpen] = useState(false);

  const event = chosenEvent !== undefined ? chosenEvent : defaultEvent;
  const { loadedRoster, replaceRoster, yourToday, fetchForEvent, dropFromToday } = useEventLists();
  /** Today's Matches under the Event in use (#146): null until they're loaded. */
  const todayList = yourToday && yourToday.event === event ? yourToday.matches : null;
  const roster = event && loadedRoster?.event === event ? loadedRoster.players : null;
  const recordingFor = draft.recordingFor;
  /**
   * The layout in use: the one kept, or with none kept, Court for a New Player and Steps for anyone
   * else (#151); null until the recent Players say which.
   */
  const layout: Layout | null = keptLayout ?? (recent ? (recent.newPlayer ? "court" : "steps") : null);
  /** The court layouts' drawings: on any of them the steps are the same (#151, #152, #153). */
  const CourtDrawing = layout ? COURT_DRAWINGS[layout] : undefined;
  const onCourt = CourtDrawing !== undefined;
  /**
   * Courts' one court is small enough to stay on screen after a save, above the next Match (#153),
   * but not with an Invite in the Saved note too: then it waits, as on Court. A Scorekeeper or Admin,
   * who has the Recording for line, gets every court of a Round instead (#154).
   */
  const courtStays = layout === "courts" && !(justSaved && noteGivesInvites(justSaved.newPlayers, !isGuest));
  /** On Courts, a Club's Scorekeepers and Admins get every court of a Round (#154). */
  const roundMode = layout === "courts" && canRecordForOthers;
  const activeRound = roundMode ? round : null;
  const roundGlow = activeRound ? glowingSpot(activeRound, roundSpot) : null;
  /** The Players on the Event's Roster: undefined until known, null with No Event. */
  const rosterSize = event === undefined ? undefined : event === null ? null : roster?.length;

  // ---------------------------------------------------------------------------
  // Loading
  // ---------------------------------------------------------------------------

  useEffect(() => {
    setScheme(loadScheme());
    setKeptLayout(loadLayout());
    setChosenEvent(loadEvent());
    setPrefsLoaded(true);
  }, []);

  // Recording for is offered to Admins and Scorekeepers only, and kept for the
  // Club Day. It goes back to Me when the permission is removed.
  useEffect(() => {
    if (!recent) return;
    const kept = canRecordForOthers ? loadRecordingFor() : "me";
    if (kept) setDraft((d) => switchRecordingFor(d, kept, myName));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recent === null, canRecordForOthers]);

  // A Round starts once the Roster says how many courts: Players ÷ 4, or the number kept for the
  // Event. Each Event has its own, kept on the phone for the Club Day (#155). While nobody is on
  // Round 1's courts, it follows the Roster; a later Round keeps the number of courts of the one before.
  useEffect(() => {
    if (!roundMode || event === undefined || rosterSize === undefined) return;
    const count = loadCourtCount(event) ?? startingCourts(rosterSize);
    const follow = (r: Round) => (r.number === 1 && isUntouched(r) ? withCourtCount(r, count) : r);
    if (!sameEvent(roundEvent, event)) {
      // A kept Round is as it was saved, Recording for and all: the setting may not be in yet.
      const kept = loadRound(event);
      setRound(kept ? follow(kept) : blankRound(1, count, recordingFor, myName));
      setRoundEvent(event);
      setRoundSpot(null);
      setMoved(null);
      // Another Event's Round saved: its Saved note and Undo go with it.
      if (roundEvent !== undefined) setJustSaved((j) => (j?.kind === "round" ? null : j));
      return;
    }
    setRound((r) => r && follow(r));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roundMode, event, rosterSize]);

  // The phone keeps the Round as it stands, for its Event (#155).
  useEffect(() => {
    if (round && roundEvent !== undefined) saveRound(roundEvent, round);
  }, [round, roundEvent]);

  // With Me you're on Court 1 of the Round, with Others on no court; your name arrives with the session.
  useEffect(() => {
    setRound((r) => r && switchRoundRecordingFor(r, recordingFor, myName));
  }, [recordingFor, myName]);

  // The Recorder's name arrives with the session.
  useEffect(() => {
    setDraft((d) => {
      const first = d.slots[0];
      if (first?.kind !== "me" || first.name === myName) return d;
      return { ...d, slots: [{ kind: "me", name: myName }, d.slots[1], d.slots[2], d.slots[3]] };
    });
  }, [myName]);

  const fetchDefaultEvent = useCallback(() => {
    fetch("/api/events/default")
      .then((r) => r.json())
      .then((data: { event?: string | null; automatic?: string | null; timeZone?: string; firstMatch?: boolean }) => {
        setFirstMatch(data.firstMatch === true);
        setServerAutomatic(data.automatic ?? null);
        if (!data.event) throw new Error("no default Event");
        if (data.timeZone) setClubTimeZone(data.timeZone);
        setDefaultEvent(data.event);
      })
      .catch(() => setDefaultEvent(sessionName ? autoEventName(new Date(), sessionName) : null));
  }, [sessionName]);

  useEffect(() => fetchRecentPlayers(), [fetchRecentPlayers]);
  // A New Player who lands on Court keeps it: it doesn't change under them once they aren't new.
  useEffect(() => {
    if (!prefsLoaded || keptLayout !== null || layout !== "court") return;
    setKeptLayout("court");
    saveLayout("court");
  }, [prefsLoaded, keptLayout, layout]);
  useEffect(() => {
    if (prefsLoaded && event !== undefined) fetchForEvent(event);
  }, [prefsLoaded, event, fetchForEvent]);
  useEffect(() => {
    if (sessionStatus === "authenticated") fetchDefaultEvent();
  }, [sessionStatus, fetchDefaultEvent]);

  // A phone can keep the screen open overnight: on a new Club Day, the Event
  // chosen yesterday gives way to the default.
  const eventDay = useRef(clubDayKey(new Date()));
  useEffect(() => {
    const onVisible = () => {
      const today = clubDayKey(new Date());
      if (document.visibilityState !== "visible" || today === eventDay.current) return;
      eventDay.current = today;
      setChosenEvent(loadEvent());
      setDefaultEvent(undefined);
      fetchDefaultEvent();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [fetchDefaultEvent]);

  // ---------------------------------------------------------------------------
  // Changes
  // ---------------------------------------------------------------------------

  /** Any change to the Match drops a duplicate warning or error about the old one. */
  function change(next: (d: Draft) => Draft) {
    setDraft(next);
    setDuplicate(null);
    setSubmitError(null);
  }

  function keepEvent(next: string | null) {
    setChosenEvent(next);
    saveEvent(next);
  }

  function chooseEvent(next: string | null) {
    keepEvent(next);
    setSheet(null);
  }

  /** The Event in use was deleted: back to the default. */
  function dropEvent() {
    forgetEvent();
    setChosenEvent(undefined);
    setDefaultEvent(undefined);
    fetchDefaultEvent();
  }

  function chooseRecordingFor(next: RecordingFor) {
    saveRecordingFor(next);
    change((d) => switchRecordingFor(d, next, myName));
    setJustSaved(null); // the next Match starts, for the new setting
    setSpotFocus(null);
    setRoundSpot(null);
  }

  function flipScheme() {
    const next = scheme === "dark" ? "light" : "dark";
    setScheme(next);
    saveScheme(next);
  }

  /** A card picked in the layout picker (#147): the phone keeps it. */
  function chooseLayout(next: Layout) {
    setKeptLayout(next);
    saveLayout(next);
    setSheet(null);
  }

  function enterScore(team: Team, score: number) {
    change((d) => setScore(d, team, score));
    setScoreFocus(null);
  }

  function clearScoreOf(team: Team) {
    change((d) => clearScore(d, team));
    setScoreFocus(team);
  }

  function enterBothScores([team1, team2]: [number, number]) {
    change((d) => setScore(setScore(d, 0, team1), 1, team2));
    setScoreFocus(null);
  }

  /** The finished Match's score was tapped: both scores go, and the score in one tap comes back. */
  function changeTheScore() {
    change((d) => clearScore(clearScore(d, 0), 1));
    setScoreFocus(null);
    setPadOpen(false);
  }

  /** A name was tapped to clear it: with no score in yet, the score is one tap again once the four are in. */
  function clearName(slot: number) {
    change((d) => clearSlot(d, slot));
    setPadOpen(false);
    setSpotFocus(slot); // in Court, its spot glows
  }

  /**
   * Undo on the Today sheet's newest row (#149): the Match is made Void, leaves the list and the
   * count, and comes back on the screen as it was before Save, in place of anything half filled in.
   * Answers why it couldn't be undone, for the sheet to say.
   */
  async function undoMatch(matchId: string): Promise<string | null> {
    const undone = await postUndo([matchId], "This Match couldn't be undone. It's still saved.");
    if (typeof undone === "string") return undone;
    if (activeRound) {
      // On a Round, it comes back on Court 1, with as many courts as before, under the Round it was
      // saved in: the newest Match is from the Round before the one on the screen.
      changeRound((r) => {
        const back = roundFromUndone(Math.max(1, r.number - 1), [matchId], undone, myName);
        return back ? undoneIntoRound(r, back) : r;
      });
      setRoundSpot(null);
    } else {
      startNext(draftFromSaved(undone.find((m) => m.id === matchId)!, myName));
    }
    setSheet(null);
    return null;
  }

  /** Undo in the Saved note after a Round (#154): every Match in it at once, and the Round back on the screen, as it was saved. */
  async function undoRound(saved: Round, matchIds: string[]): Promise<string | null> {
    const undone = await postUndo(matchIds, "This Round couldn't be undone. It's still saved.");
    if (typeof undone === "string") return undone;
    changeRound((r) => {
      const back = roundFromUndone(saved.number, matchIds, undone, myName);
      return back ? { ...back, fill: saved.fill } : r;
    });
    setRoundSpot(null);
    setScoringCourt(null);
    return null;
  }

  /** Undo (#149): the Matches made Void and off Today's list, or why they couldn't be (`failed` and the reason). */
  async function postUndo(matchIds: string[], failed: string): Promise<UndoneMatch[] | string> {
    try {
      const res = await fetch("/api/matches/undo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ matchIds }),
      });
      const data = (await res.json().catch(() => ({}))) as { matches?: UndoneMatch[]; message?: string };
      const undone = data.matches ?? [];
      if (!res.ok || !matchIds.every((id) => undone.some((m) => m.id === id))) {
        return data.message ? `${failed} ${data.message}` : failed;
      }
      dropFromToday(matchIds);
      return undone;
    } catch {
      return failed;
    }
  }

  /** Any change to the Round drops a duplicate warning or error about it, the Saved note, and the line about a move. */
  function changeRound(next: (r: Round) => Round) {
    setRound((r) => r && next(r));
    setDuplicate(null);
    setSubmitError(null);
    setJustSaved(null);
    setMoved(null);
  }

  /** − or +: the phone keeps the number of courts for the Event (#154). */
  function setCourts(count: number) {
    if (!activeRound) return;
    const next = withCourtCount(activeRound, count);
    if (event !== undefined) saveCourtCount(event, next.courts.length);
    changeRound(() => next);
  }

  /**
   * A name on a Round's court was tapped: its spot clears, and glows, and from Round 2 that Player
   * sits out. From Round 2, while a spot on another court glows, the Player moves there instead,
   * and their old spot glows next (#155).
   */
  function tapRoundName(spot: Spot) {
    if (!activeRound) return;
    const p = playerAt(activeRound, spot);
    if (p && movesOnTap(activeRound, roundSpot, spot)) {
      const to = roundSpot;
      changeRound((r) => moveToSpot(r, to, spot));
      setMoved({ name: p.name, to: to.court + 1 });
    } else {
      changeRound((r) => clearSpot(r, spot));
    }
    setRoundSpot(spot);
  }

  /** Winners up, Shuffle or Same: the courts fill again, for everyone in the Round and on the Roster (#155). */
  function fillRoundBy(way: FillWay) {
    changeRound((r) => refillRound(r, way, [...whoIsPlaying(r), ...rosterPlayers]));
    setRoundSpot(null);
  }

  function scoreRoundCourt(scores: [number, number]) {
    if (scoringCourt === null) return;
    const court = scoringCourt;
    changeRound((r) => scoreCourt(r, court, scores));
    setScoringCourt(null);
  }

  /** A name picked: on a court into the glowing spot, on a Round into its glowing spot, otherwise into the first empty slot. */
  function pick(player: DraftPlayer) {
    if (activeRound) {
      if (roundGlow) changeRound((r) => fillSpot(r, roundGlow, player));
      setRoundSpot(null);
    } else {
      change((d) => (onCourt ? fillSlot(d, targetSlot(d, spotFocus), player) : fillNext(d, player)));
      setSpotFocus(null);
    }
    setSheet(null);
  }

  const isTaken = useCallback(
    (id: string) => (activeRound ? isOnRound(activeRound, id) : draft.slots.some((p) => p?.kind === "player" && p.id === id)),
    [draft, activeRound],
  );

  // ---------------------------------------------------------------------------
  // Submit
  // ---------------------------------------------------------------------------

  /** Saving: the button is off, and a dropped connection says so. */
  async function saving(work: () => Promise<void>) {
    setSubmitting(true);
    setSubmitError(null);
    setDuplicate(null);
    try {
      await work();
    } catch {
      setSubmitError("Network error — please try again");
    } finally {
      setSubmitting(false);
    }
  }

  /**
   * Sends a batch to POST /api/matches. Answers what the save said, or null when it was refused: a
   * probable duplicate shows in the warning box, each named for its court on a Round (`whereIs`), and
   * anything else as an error.
   */
  async function postBatch(matches: ReturnType<typeof toBatchMatch>[], whereIs: (index: number) => string) {
    const res = await fetch("/api/matches", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ event, timeZone: deviceTimeZone(), matches }),
    });
    const data = (await res.json()) as BatchAnswer;
    // Every one is named, as Save anyway keeps them all.
    const found = (data.duplicates ?? []).flatMap((d) =>
      d.existing ? [{ id: d.existing.id, text: whereIs(d.index) + duplicateWarningText(d.existing) }] : [],
    );
    if (res.status === 409 && found.length > 0) {
      setDuplicate(found);
      return null;
    }
    if (!res.ok) {
      setSubmitError(data.message ?? data.error ?? "Something went wrong");
      setLimitHit(data.error === "guest_limit");
      return null;
    }
    return data;
  }

  /** What Saved shows, from the save's answer; the server answers with an existing Event's own spelling. */
  function savedFrom(data: BatchAnswer, line: string, drafts: Draft[]): Saved {
    return {
      line,
      event: data.event === undefined ? (event ?? null) : data.event,
      matchesToday: data.eventMatchesToday ?? null,
      newPlayers: data.newPlayers ?? [],
      clubStarted: data.clubStarted ?? null,
      others: othersIn(drafts),
      matchesToRating: data.matchesToRating ?? 0,
      slidesTitle: slidesTitleFor(drafts.length, data.recorderFirstMatch === true),
      typed: false,
    };
  }

  async function submit(keep = false) {
    if (submitting || event === undefined || !isFinished(draft) || winner(draft) === "tie") return;
    await saving(async () => {
      const data = await postBatch([toBatchMatch(draft, keep)], () => "");
      if (!data) return;
      const next = savedFrom(data, resultLine(draft) ?? "", [draft]);
      if (keepsSavedScreen(next)) {
        showSaved(next);
        return;
      }
      startNext(blankDraft(recordingFor, myName));
      const line = savedLine(draft) ?? "";
      setJustSaved({
        kind: "match",
        words: `Saved · ${line}`,
        undoName: line,
        matchIds: (data.matches ?? []).slice(0, 1).map((m) => m.id),
        newPlayers: next.newPlayers,
        picks: nextPicks(draft, next.newPlayers),
      });
      afterSaving(next.event);
    });
  }

  /** Save Round 1 · 3 Matches (#154): every court's Match together, then the next Round, filled by Winners up (#155). */
  async function submitRound(keep = false) {
    const saved = activeRound;
    if (submitting || event === undefined || !saved || !allScored(saved)) return;
    await saving(async () => {
      const data = await postBatch(toRoundBatch(saved, keep), (index) => `Court ${index + 1} · `);
      if (!data) return;
      const words = roundSavedLine(saved);
      const next = savedFrom(data, words, saved.courts);
      setRound(
        nextRound(saved, { sittingOut: roundSittingOut, playing: rosterPlayers, made: next.newPlayers, random: Math.random }),
      );
      setRoundSpot(null);
      if (keepsSavedScreen(next)) {
        showSaved(next);
        return;
      }
      setJustSaved({
        kind: "round",
        words,
        undoName: `Round ${saved.number}`,
        matchIds: (data.matches ?? []).map((m) => m.id),
        newPlayers: next.newPlayers,
        round: saved,
      });
      afterSaving(next.event);
    });
  }

  /**
   * The Saved screen stays, until they're reviewed, for a typed round, a first Match that starts a
   * Club, a Guest's offer to add an email, and a New Player's first Match, whose Done opens the slides.
   */
  function keepsSavedScreen(next: Saved): boolean {
    return next.typed || next.clubStarted !== null || emailOfferDue() || slidesDue(next.matchesToRating);
  }

  /** A Guest is offered to add an email once, on Saved after their first Match (#63). */
  const emailOfferDue = () => isGuest && !wasAddEmailOffered();

  /** A New Player's first Done opens the slides, once on this phone (#102). */
  const slidesDue = (matchesToRating: number) => matchesToRating > 0 && !wereSlidesSeen();

  /** The Event just used stays for the rest of the Club Day, and everyone recorded has joined its Roster. */
  function afterSaving(savedEvent: string | null) {
    keepEvent(savedEvent);
    fetchRecentPlayers();
    fetchForEvent(savedEvent);
  }

  function showSaved(next: Saved) {
    if (emailOfferDue()) {
      noteAddEmailOffered();
      setOfferEmail(true);
    }
    if (next.clubStarted) {
      // The Club is open now: the header shows it, the Admin link and the join
      // link work straight away, and this was the first Match.
      setFirstMatch(false);
      const switched = Promise.resolve(updateSession?.({ clubSwitched: true }));
      setClubReady(switched);
      void switched.finally(() => router.refresh());
    }
    setSaved(next);
    setView("saved");
    afterSaving(next.event);
  }

  function recordMore() {
    setSaved(null);
    setOfferEmail(false);
    setTypedText("");
    setReading(null);
    setView("type");
  }

  /** The next Match starts: a quick pick's four, or a new Match; the Saved note goes. */
  function startNext(next: Draft) {
    change(() => next);
    setJustSaved(null);
    setScoreFocus(null);
    setPadOpen(false);
    setSpotFocus(null);
  }

  /** On Courts after a save, an empty spot was tapped: a new Match starts, that spot filled first (#153). */
  function startAtSpot(slot: number) {
    startNext(blankDraft(recordingFor, myName));
    setSpotFocus(slot);
  }

  /** The Saved note's Undo: the Match, or the whole Round; none when the save didn't say which. */
  function undoFor(saved: JustSaved): (() => Promise<string | null>) | null {
    const { matchIds } = saved;
    if (matchIds.length === 0) return null;
    if (saved.kind === "round") {
      const { round } = saved;
      return () => undoRound(round, matchIds);
    }
    return () => undoMatch(matchIds[0]!);
  }

  function recordAnother() {
    setSaved(null);
    setOfferEmail(false);
    setView("entry");
    startNext(blankDraft(recordingFor, myName));
  }

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------

  // Who the Club has to pick from: the Roster first, then recent Players.
  // Null until both are known, so the names never move under a finger.
  const known = useMemo(() => {
    if (!recent || (event !== null && !roster)) return null;
    const onRoster = (roster ?? []).filter((p) => recordingFor === "others" || !p.you);
    const list = recordingFor === "others" ? recent.othersPlayers : recent.players;
    return [...onRoster, ...list.filter((p) => !onRoster.some((r) => r.id === p.id))];
  }, [event, roster, recent, recordingFor]);
  /** The name grid: everyone known who isn't in the Match yet. */
  const pool = useMemo(() => (known ?? []).filter((p) => !isTaken(p.id)), [known, isTaken]);
  /** The Club has nobody to pick (#100); a failed load isn't taken for an empty Club. */
  const nobodyToPick = known !== null && known.length === 0 && !recent?.failed;

  /** Who the review offers: the Roster, then everyone recent, the Recorder included. */
  const choices = useMemo((): Choices => {
    const me: DraftPlayer = { kind: "me", name: reading?.recorder.name ?? myName };
    const player = (p: RecentPlayer): DraftPlayer => ({ kind: "player", id: p.id, name: p.displayName });
    const list = (canRecordForOthers ? recent?.othersPlayers : recent?.players) ?? [];
    const onRoster = roster ?? [];
    return {
      roster: onRoster.map((p) => (p.you ? me : player(p))),
      recent: [
        ...list.filter((p) => !onRoster.some((r) => r.id === p.id)).map(player),
        ...(onRoster.some((p) => p.you) ? [] : [me]),
      ],
    };
  }, [reading, myName, canRecordForOthers, recent, roster]);

  /** Opens the Roster straight from the names; null for No Event, or until it has loaded. */
  const openRoster = roster ? () => setSheet("roster") : null;

  /** Who plays in a Round (#155): the Roster's Players, you among them as yourself with Me. */
  const asRoundPlayers = (list: RosterPlayer[]): DraftPlayer[] =>
    list.map((p) => (p.you && recordingFor === "me" ? { kind: "me", name: myName } : { kind: "player", id: p.id, name: p.displayName }));
  const rosterPlayers = asRoundPlayers(roster ?? []);
  /** Who sits out: from Round 2 as the fill says; in Round 1 the Roster's Players not on a court. */
  const roundSittingOut = !activeRound
    ? []
    : activeRound.fill
      ? activeRound.fill.sittingOut
      : rosterPlayers.filter((p) => p.kind === "player" && !isOnRound(activeRound, p.id));

  /** The slot the next name fills: on a court the glowing spot, otherwise the first empty slot. */
  const slot = onCourt ? targetSlot(draft, spotFocus) : nextSlot(draft);
  // With nobody to pick, each place's name field is already open (#100). After
  // the first name is in, the next field takes the focus, ready for typing.
  const typedOne = draft.slots.some((p) => p !== null && p.kind !== "me");
  const nameField =
    nobodyToPick && slot !== -1 ? (
      <OpenNameField key={slot} autoFocus={typedOne} isTaken={isTaken} onPick={pick} />
    ) : null;
  const scoreTeam = nextScoreTeam(draft);
  /** With neither score in, the score is one tap, unless today's pad was asked for. */
  const oneTap = !padOpen && draft.scores[0] === null && draft.scores[1] === null;
  const finished = isFinished(draft);
  const tie = winner(draft) === "tie";
  /** Next Match? after a Match is saved; null otherwise, as Steps shows its names in its place. */
  const nextMatch =
    justSaved?.kind === "match" ? <NextMatch picks={justSaved.picks} onPick={(p) => startNext(p.draft)} /> : null;

  /**
   * What's asked next, under Steps' summary line or under the court: a name, the score in one
   * tap, or each Team's points on today's pad. Under a court, the question is smaller and the
   * court shows which spot is being filled, so there's no hint.
   */
  const asked = nameQuestion(draft, slot);
  const askNext = (onCourt: boolean) =>
    asked ? (
      <>
        <Question
          text={asked.question}
          hint={onCourt ? null : asked.hint}
          action={openRoster && <RosterLink onClick={openRoster} />}
          onCourt={onCourt}
        />
        {nameField ?? (
          <div className="grid grid-cols-2 gap-2">
            {pool.map((p) => (
              <NameTile key={p.id} name={p.displayName} onClick={() => pick({ kind: "player", id: p.id, name: p.displayName })} />
            ))}
            <SearchTile onClick={() => setSheet("search")} />
          </div>
        )}
      </>
    ) : oneTap ? (
      <>
        <Question text="Who won? Tap the score" hint={null} onCourt={onCourt} />
        <OneTapScore draft={draft} onScore={enterBothScores} onOther={() => setPadOpen(true)} onCourt={onCourt} />
      </>
    ) : (
      scoreTeam !== null && (
        <>
          <Question
            text={`What did ${teamNames(draft, scoreTeam)} score?`}
            onCourt={onCourt}
            hint={
              scoreTeam === 1 ? (
                <>
                  {teamNames(draft, 0)} scored {draft.scores[0]} ·{" "}
                  <button type="button" className={textLink} onClick={() => clearScoreOf(0)}>
                    change
                  </button>
                </>
              ) : null
            }
          />
          <ScorePad team={teamNames(draft, scoreTeam)} onScore={(v) => enterScore(scoreTeam, v)} />
        </>
      )
    );

  let body: React.ReactNode;
  if (!prefsLoaded || layout === null) {
    body = null;
  } else if (view === "saved" && saved && slidesOpen) {
    body = (
      <FirstSlides
        line={saved.line}
        clubName={saved.clubStarted?.name ?? null}
        event={saved.event}
        matchesToRating={saved.matchesToRating}
        title={saved.slidesTitle}
        onRecordAnother={() => {
          setSlidesOpen(false);
          (saved.typed ? recordMore : recordAnother)();
        }}
      />
    );
  } else if (view === "saved" && saved) {
    body = (
      <>
        <div className="grid place-items-center gap-2.5 pt-14 text-center">
          <div className="grid h-24 w-24 place-items-center rounded-full bg-(--em-won) text-(--em-won-ink)">
            <CheckIcon />
          </div>
          <h2 className="mt-1.5 text-[34px] font-bold">Saved</h2>
          <p className="text-lg font-semibold text-balance">{saved.line}</p>
          <p className="text-base text-(--em-sub)">
            {saved.event ?? "No Event"}
            {saved.event && saved.matchesToday !== null && ` · ${saved.matchesToday} today`}
          </p>
          {saved.clubStarted && (
            <>
              <p className="mt-3 text-lg font-semibold">You started {saved.clubStarted.name}.</p>
              {clubReady && <SavedJoinLink others={saved.others} ready={clubReady} />}
            </>
          )}
        </div>
        <div className="flex-1" />
        {/* Handed over at the court, so the newcomer claims their Player before they leave (#69). */}
        {!isGuest &&
          saved.newPlayers.map((p) => (
            <InviteButton
              key={p.id}
              playerId={p.id}
              playerName={p.displayName}
              playerFirstName={p.displayName.split(" ")[0]!}
              label={`Give ${p.displayName} their Invite`}
              triggerClassName={ghostButton}
            />
          ))}
        {offerEmail && isGuest && (
          <div className="grid gap-1 rounded-xl border-2 border-(--em-line) px-3.5 py-3 text-[15px]">
            <p>Add your email to keep your Account if you lose your phone.</p>
            <button type="button" className={`${textLink} justify-self-start py-1`} onClick={() => setAddingEmail(true)}>
              Add your email
            </button>
          </div>
        )}
        <button type="button" className={primaryButton} onClick={saved.typed ? recordMore : recordAnother}>
          {saved.typed ? "Record more" : "Record another"}
        </button>
        <Link
          href="/command"
          className={ghostButton}
          onClick={(e) => {
            // A New Player's first Done opens the slides, once on this phone (#102).
            if (slidesDue(saved.matchesToRating)) {
              e.preventDefault();
              noteSlidesSeen();
              setSlidesOpen(true);
            }
          }}
        >
          Done
        </Link>
      </>
    );
  } else if (view === "type") {
    body = (
      <TypeView
        event={event}
        recordingFor={recordingFor}
        text={typedText}
        onText={setTypedText}
        onBack={() => setView("entry")}
        onRead={(next) => {
          setReading(next);
          setView("review");
        }}
      />
    );
  } else {
    body = (
      <>
        {firstMatch && <h1 className="text-2xl font-semibold">Record your first Match</h1>}
        <TopLine
          event={event}
          todayCount={todayList?.length ?? null}
          scheme={scheme}
          layout={layout}
          onEvent={() => setSheet("event")}
          onToday={() => setSheet("today")}
          onLayout={() => setSheet("layout")}
          onType={() => setView("type")}
          onScheme={flipScheme}
        />
        {/* From Round 2 on, Recording for is settled, and the filled courts need the room (#155). */}
        {canRecordForOthers && !activeRound?.fill && <RecordingForLine value={recordingFor} onChange={chooseRecordingFor} />}
        <SavedStatus words={justSaved?.words ?? null} />
        {justSaved && (
          <SavedNote
            words={justSaved.words}
            undoName={justSaved.undoName}
            newPlayers={justSaved.newPlayers}
            invites={!isGuest}
            onUndo={undoFor(justSaved)}
          />
        )}

        {roundMode ? (
          activeRound && (
            <CourtsRound
              round={activeRound}
              glowing={roundGlow}
              chosen={roundSpot}
              scoring={scoringCourt}
              pool={pool}
              sittingOut={roundSittingOut}
              moved={moved}
              onCourts={setCourts}
              onWay={fillRoundBy}
              onRoster={openRoster}
              onSpot={setRoundSpot}
              onNameTap={tapRoundName}
              onScore={setScoringCourt}
              onPick={pick}
              onFind={() => setSheet("search")}
            />
          )
        ) : CourtDrawing ? (
          // After a save, the empty court waits for the next Match, so the note, the picks and the button
          // fit; Courts' court stays, nothing glowing, and a tapped empty spot starts the next Match there.
          nextMatch && !courtStays ? (
            nextMatch
          ) : (
            <CourtDrawing
              draft={draft}
              filling={justSaved ? -1 : slot}
              onSpot={justSaved ? startAtSpot : setSpotFocus}
              onClearSlot={clearName}
              onChangeScore={changeTheScore}
            >
              {nextMatch || (!finished && askNext(true))}
            </CourtDrawing>
          )
        ) : finished ? (
          <FinishedMatch
            draft={draft}
            onClearSlot={clearName}
            onChangeScore={changeTheScore}
          />
        ) : layout === "tray" ? (
          <TrayView
            draft={draft}
            pool={pool}
            scoreTeam={scoreTeamFor(draft, scoreFocus)}
            oneTap={oneTap}
            onOneTapScore={enterBothScores}
            onOpenPad={() => setPadOpen(true)}
            onPick={pick}
            onSearch={() => setSheet("search")}
            nameField={nameField}
            onRoster={openRoster}
            nextMatch={nextMatch}
            onClearSlot={clearName}
            onScoreBox={clearScoreOf}
            onScore={(v) => {
              const team = scoreTeamFor(draft, scoreFocus);
              if (team !== null) enterScore(team, v);
            }}
          />
        ) : (
          nextMatch ?? (
            <>
              <SummaryLine draft={draft} onClear={clearName} />
              {askNext(false)}
            </>
          )
        )}
      </>
    );
  }

  /**
   * The Round's footer: once every spot is filled or a court is scored, how many are scored, then
   * Save. From Round 2, filled already, it waits for the first score (#155).
   */
  const roundScored = activeRound ? scoredCount(activeRound) : 0;
  const roundReady = activeRound !== null && (roundScored > 0 || (roundGlow === null && !activeRound.fill));
  const showFooter =
    prefsLoaded && view === "entry" && (activeRound ? roundReady : finished || firstMatch || justSaved !== null);
  const save = activeRound ? submitRound : submit;

  return (
    <div className="enter-screen flex h-full flex-col bg-(--em-bg) pb-tab-rise text-(--em-ink)" data-scheme={scheme}>
      {view === "review" && reading ? (
        <ReviewView
          reading={reading}
          text={typedText}
          event={event}
          choices={choices}
          onEvent={() => setSheet("event")}
          onLeave={() => setView("type")}
          onSaved={(batch) => showSaved({ ...batch, typed: true })}
          onAddEmail={isGuest ? () => setAddingEmail(true) : undefined}
        />
      ) : (
        <div className="flex flex-1 flex-col gap-3 overflow-y-auto px-3.5 pt-2 pb-3 leading-tight">{body}</div>
      )}

      {showFooter && (
        <div className="grid gap-3 px-3.5 pt-2 pb-3">
          {duplicate ? (
            <div className={`${warnBox} grid gap-3`}>
              {duplicate.map((d) => (
                <div key={d.id} className="grid gap-3">
                  <p>{d.text}</p>
                  <Link href={`/match/${d.id}`} className="underline">
                    View existing match
                  </Link>
                </div>
              ))}
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  className="rounded-xl border-2 border-(--em-warn-ink) py-2.5 font-bold"
                  onClick={() => setDuplicate(null)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="rounded-xl bg-(--em-warn-ink) py-2.5 font-bold text-(--em-warn)"
                  onClick={() => save(true)}
                >
                  Save anyway
                </button>
              </div>
            </div>
          ) : submitError ? (
            <>
              <p role="alert" className="rounded-xl border-2 border-(--em-lost) px-3 py-2.5 text-[15px] font-semibold">
                {submitError}
              </p>
              {limitHit && isGuest && (
                <button type="button" className={ghostButton} onClick={() => setAddingEmail(true)}>
                  Add your email
                </button>
              )}
            </>
          ) : null}
          {activeRound ? (
            allScored(activeRound) ? (
              <>
                <p className="text-center text-[15px] text-(--em-sub)">Tap a court to change its score or its Players.</p>
                {duplicate || submitting || event === undefined ? (
                  <button type="button" className={offButton} disabled>
                    {submitting ? "Saving…" : saveRoundLabel(activeRound)}
                  </button>
                ) : (
                  <button type="button" className={primaryButton} onClick={() => submitRound()}>
                    {saveRoundLabel(activeRound)}
                  </button>
                )}
              </>
            ) : (
              <p className="text-center text-[15px] font-semibold text-(--em-sub)">
                {roundScored} of {activeRound.courts.length} courts scored
              </p>
            )
          ) : justSaved ? (
            <button type="button" className={primaryButton} onClick={() => startNext(blankDraft(recordingFor, myName))}>
              Other Players
            </button>
          ) : !finished ? null : tie || duplicate || submitting || event === undefined ? (
            <button type="button" className={offButton} disabled>
              {submitting ? "Saving…" : "Save Match"}
            </button>
          ) : (
            <button type="button" className={primaryButton} onClick={() => submit()}>
              Save Match
            </button>
          )}
          {firstMatch && (
            <p className="text-center text-base text-(--em-sub)">
              Does someone in your group already use Vector? Ask them for their link.
            </p>
          )}
        </div>
      )}

      {(sheet === "event" || sheet === "roster") && (
        <EventSheet
          current={event}
          automatic={serverAutomatic ?? (sessionName ? autoEventName(new Date(), sessionName, clubTimeZone) : null)}
          roster={roster}
          suggestions={(canRecordForOthers ? recent?.othersPlayers : recent?.players) ?? []}
          startAtRoster={sheet === "roster"}
          onPick={chooseEvent}
          yourMatchesToday={todayList?.length ?? 0}
          onSwitch={keepEvent}
          onMoved={(to) => {
            keepEvent(to);
            fetchForEvent(to); // their Players have joined its Roster
          }}
          onRosterChange={(players) => {
            if (!event) return;
            replaceRoster(event, players);
            // From Round 2, until a court is scored, the courts fill again from who's on it (#155).
            if (activeRound?.fill && scoredCount(activeRound) === 0) {
              const onRosterBefore = new Set((roster ?? []).map((p) => p.id));
              const addedByHand = whoIsPlaying(activeRound).filter((p) => p.kind !== "player" || !onRosterBefore.has(p.id));
              const way = activeRound.fill.way;
              changeRound((r) => refillRound(r, way, [...asRoundPlayers(players), ...addedByHand]));
              setRoundSpot(null);
            }
          }}
          onCurrentDeleted={dropEvent}
          onClose={() => setSheet(null)}
        />
      )}
      {sheet === "today" && event !== undefined && (
        <TodaySheet event={event} matches={todayList} timeZone={clubTimeZone} onUndo={undoMatch} onClose={() => setSheet(null)} />
      )}
      {sheet === "layout" && layout && <LayoutSheet layout={layout} onPick={chooseLayout} onClose={() => setSheet(null)} />}
      {activeRound && scoringCourt !== null && activeRound.courts[scoringCourt] && (
        <CourtScoreSheet
          key={scoringCourt}
          court={activeRound.courts[scoringCourt]}
          number={scoringCourt + 1}
          onScore={scoreRoundCourt}
          onClose={() => setScoringCourt(null)}
        />
      )}
      {sheet === "search" && (
        <PlayerSearchSheet
          isTaken={isTaken}
          onPick={pick}
          onClose={() => setSheet(null)}
        />
      )}
      {addingEmail && (
        <AddEmailSheet
          onClose={() => setAddingEmail(false)}
          onAdded={() => {
            // No longer a Guest, so the limit no longer applies.
            if (limitHit) setSubmitError(null);
            setLimitHit(false);
          }}
        />
      )}
    </div>
  );
}
