"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import {
  blankDraft,
  clearScore,
  clearSlot,
  fillNext,
  isFinished,
  isFixed,
  nameQuestion,
  nextScoreTeam,
  nextSlot,
  othersIn,
  resultLine,
  scoreTeamFor,
  setScore,
  switchRecordingFor,
  teamNames,
  toBatchMatch,
  winner,
  type Draft,
  type DraftPlayer,
  type RecordingFor,
  type Team,
} from "@/lib/enter/draft";
import {
  forgetEvent,
  loadEvent,
  noteAddEmailOffered,
  noteSlidesSeen,
  wasAddEmailOffered,
  wereSlidesSeen,
  loadLayout,
  loadRecordingFor,
  loadScheme,
  saveEvent,
  saveLayout,
  saveRecordingFor,
  saveScheme,
  type Layout,
  type Scheme,
} from "@/lib/enter/device-prefs";
import { autoEventName } from "@/lib/auto-event-name";
import type { RosterPlayer } from "@/lib/services/roster";
import { clubDayKey, deviceTimeZone } from "@/lib/time/club-day";
import { duplicateWarningText, type EarlierMatchSummary } from "@/lib/duplicate-warning";
import ScorePad from "@/components/enter/match/ScorePad";
import FinishedMatch from "@/components/enter/match/FinishedMatch";
import { OpenNameField } from "@/components/enter/match/PlayerSearch";
import PlayerSearchSheet from "@/components/enter/match/PlayerSearchSheet";
import EventSheet from "@/components/enter/match/EventSheet";
import TypeView, { type Reading } from "@/components/enter/match/TypeView";
import ReviewView, { type SavedBatch, type StartedClub } from "@/components/enter/match/ReviewView";
import type { NewPlayer } from "@/lib/services/match-batch";
import InviteButton from "@/components/players/InviteButton";
import type { Choices } from "@/components/enter/match/PlayerPicker";
import TrayView from "@/components/enter/match/TrayView";
import AddEmailSheet from "@/components/enter/match/AddEmailSheet";
import SavedJoinLink from "@/components/enter/match/SavedJoinLink";
import FirstSlides, { slidesTitleFor } from "@/components/enter/match/FirstSlides";
import {
  CameraIcon,
  CheckIcon,
  MoonIcon,
  PencilIcon,
  PinIcon,
  RosterLink,
  StepsIcon,
  SunIcon,
  TrayIcon,
  bigTile,
  ghostButton,
  offButton,
  primaryButton,
  searchTile,
  textLink,
  warnBox,
} from "@/components/enter/match/ui";

// ---------------------------------------------------------------------------
// Enter Match (spec #15, "The Enter Match screen"; the reference is the
// prototype on branch prototype/enter-match-v2), in one of two layouts the
// Recorder switches between at any time without losing what's filled in:
// Steps, one question per screen under a summary line that builds the Match;
// or Tray, the Match card on top with names and scores in a bottom panel.
// Then the finished Match as two large blocks, then Saved. It saves through
// POST /api/matches as a batch of one.
//
// Or Type (#41): a whole round typed, one Match per line, read into Match cards
// that are checked and submitted together.
// ---------------------------------------------------------------------------

interface RecentPlayer {
  id: string;
  displayName: string;
}

interface Recent {
  players: RecentPlayer[];
  canRecordForOthers: boolean;
  /** For Recording for Others. */
  othersPlayers: RecentPlayer[];
  /** They couldn't be loaded, so the Club may well have names. */
  failed?: boolean;
}

interface Saved extends SavedBatch {
  /** Typed and reviewed, so "Record more" goes back to typing. */
  typed: boolean;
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
  const [layout, setLayout] = useState<Layout>("steps");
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
  const [recent, setRecent] = useState<Recent | null>(null);
  const canRecordForOthers = recent?.canRecordForOthers ?? false;
  /** The Roster last loaded, and the Event it belongs to. */
  const [loadedRoster, setLoadedRoster] = useState<{ event: string; players: RosterPlayer[] } | null>(null);
  /** How many Matches you recorded today under an Event, or No Event: offered to move when switching. */
  const [yourToday, setYourToday] = useState<{ event: string | null; count: number } | null>(null);

  const [draft, setDraft] = useState<Draft>(() => blankDraft("me", myName));
  /** The Team whose score box was tapped last in Tray, until its score is in. */
  const [scoreFocus, setScoreFocus] = useState<Team | null>(null);

  const [view, setView] = useState<"entry" | "type" | "review" | "saved">("entry");
  /** The round as typed: kept until it's submitted, so a bad reading can be tried again. */
  const [typedText, setTypedText] = useState("");
  const [reading, setReading] = useState<Reading | null>(null);
  const [sheet, setSheet] = useState<"event" | "roster" | "search" | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  /** The Guest limit refused the Match (#62). */
  const [limitHit, setLimitHit] = useState(false);
  const [duplicate, setDuplicate] = useState<{ id: string; text: string } | null>(null);
  const [saved, setSaved] = useState<Saved | null>(null);
  /** Settles once the session knows the Club this Match started, so its Join link can load (#101). */
  const [clubReady, setClubReady] = useState<Promise<unknown> | null>(null);
  /** The slides opened from Saved's Done (#102). */
  const [slidesOpen, setSlidesOpen] = useState(false);

  const event = chosenEvent !== undefined ? chosenEvent : defaultEvent;
  const roster = event && loadedRoster?.event === event ? loadedRoster.players : null;
  const recordingFor = draft.recordingFor;

  // ---------------------------------------------------------------------------
  // Loading
  // ---------------------------------------------------------------------------

  useEffect(() => {
    setScheme(loadScheme());
    setLayout(loadLayout());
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

  // The Recorder's name arrives with the session.
  useEffect(() => {
    setDraft((d) => {
      const first = d.slots[0];
      if (first?.kind !== "me" || first.name === myName) return d;
      return { ...d, slots: [{ kind: "me", name: myName }, d.slots[1], d.slots[2], d.slots[3]] };
    });
  }, [myName]);

  const fetchRecentPlayers = useCallback(() => {
    fetch("/api/players/recent")
      .then((r) => r.json())
      .then((data: Partial<Recent>) =>
        setRecent({
          players: data.players ?? [],
          canRecordForOthers: data.canRecordForOthers ?? false,
          othersPlayers: data.othersPlayers ?? [],
        }),
      )
      .catch(() =>
        setRecent((old) => old ?? { players: [], canRecordForOthers: false, othersPlayers: [], failed: true }),
      );
  }, []);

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

  const rosterGen = useRef(0);
  const fetchRoster = useCallback((forEvent: string) => {
    const gen = ++rosterGen.current; // the latest request wins
    fetch(`/api/events/roster?event=${encodeURIComponent(forEvent)}`)
      .then((r) => r.json())
      .then((data: { players?: RosterPlayer[] }) => {
        if (!data.players) throw new Error("no Roster");
        if (gen === rosterGen.current) setLoadedRoster({ event: forEvent, players: data.players });
      })
      .catch(() => {
        if (gen !== rosterGen.current) return;
        // Keep what was loaded before, or show recent Players only.
        setLoadedRoster((old) => (old?.event === forEvent ? old : { event: forEvent, players: [] }));
      });
  }, []);

  const yourTodayGen = useRef(0);
  const fetchYourToday = useCallback((forEvent: string | null) => {
    const gen = ++yourTodayGen.current;
    fetch(`/api/events/move${forEvent === null ? "" : `?from=${encodeURIComponent(forEvent)}`}`)
      .then((r) => r.json())
      .then((data: { count?: number }) => {
        if (gen === yourTodayGen.current) setYourToday({ event: forEvent, count: data.count ?? 0 });
      })
      .catch(() => {}); // then nothing is offered
  }, []);

  /** Reads what belongs to the Event in use: on choosing it, and once Matches are saved or moved to it. */
  const fetchForEvent = useCallback(
    (forEvent: string | null) => {
      if (forEvent) fetchRoster(forEvent);
      fetchYourToday(forEvent);
    },
    [fetchRoster, fetchYourToday],
  );

  useEffect(() => fetchRecentPlayers(), [fetchRecentPlayers]);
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
  }

  function flipScheme() {
    const next = scheme === "dark" ? "light" : "dark";
    setScheme(next);
    saveScheme(next);
  }

  function flipLayout() {
    const next = layout === "steps" ? "tray" : "steps";
    setLayout(next);
    saveLayout(next);
  }

  function enterScore(team: Team, score: number) {
    change((d) => setScore(d, team, score));
    setScoreFocus(null);
  }

  function clearScoreOf(team: Team) {
    change((d) => clearScore(d, team));
    setScoreFocus(team);
  }

  function pick(player: DraftPlayer) {
    change((d) => fillNext(d, player));
    setSheet(null);
  }

  const isTaken = useCallback(
    (id: string) => draft.slots.some((p) => p?.kind === "player" && p.id === id),
    [draft],
  );

  // ---------------------------------------------------------------------------
  // Submit
  // ---------------------------------------------------------------------------

  async function submit(keep = false) {
    if (submitting || event === undefined || !isFinished(draft) || winner(draft) === "tie") return;
    setSubmitting(true);
    setSubmitError(null);
    setDuplicate(null);

    try {
      const res = await fetch("/api/matches", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ event, timeZone: deviceTimeZone(), matches: [toBatchMatch(draft, keep)] }),
      });
      const data = (await res.json()) as {
        error?: string;
        message?: string;
        duplicates?: { index: number; existing?: EarlierMatchSummary & { id: string } }[];
        event?: string | null;
        eventMatchesToday?: number | null;
        newPlayers?: NewPlayer[];
        clubStarted?: StartedClub | null;
        matchesToRating?: number;
        recorderFirstMatch?: boolean;
      };

      const existing = data.duplicates?.[0]?.existing;
      if (res.status === 409 && existing) {
        setDuplicate({ id: existing.id, text: duplicateWarningText(existing) });
        return;
      }
      if (!res.ok) {
        setSubmitError(data.message ?? data.error ?? "Something went wrong");
        setLimitHit(data.error === "guest_limit");
        return;
      }

      // The server answers with an existing Event's own spelling.
      const savedEvent = data.event === undefined ? event : data.event;
      const matchesToday = data.eventMatchesToday ?? null;
      showSaved({
        line: resultLine(draft) ?? "",
        event: savedEvent,
        matchesToday,
        newPlayers: data.newPlayers ?? [],
        clubStarted: data.clubStarted ?? null,
        others: othersIn([draft]),
        matchesToRating: data.matchesToRating ?? 0,
        slidesTitle: slidesTitleFor(1, data.recorderFirstMatch === true),
        typed: false,
      });
    } catch {
      setSubmitError("Network error — please try again");
    } finally {
      setSubmitting(false);
    }
  }

  /** The Event just used stays for the rest of the Club Day. */
  function showSaved(next: Saved) {
    if (isGuest && !wasAddEmailOffered()) {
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
    keepEvent(next.event);
    setSaved(next);
    setView("saved");
    fetchRecentPlayers();
    fetchForEvent(next.event); // everyone recorded has joined its Roster
  }

  function recordMore() {
    setSaved(null);
    setOfferEmail(false);
    setTypedText("");
    setReading(null);
    setView("type");
  }

  function recordAnother() {
    setDraft(blankDraft(recordingFor, myName));
    setScoreFocus(null);
    setSaved(null);
    setOfferEmail(false);
    setDuplicate(null);
    setSubmitError(null);
    setView("entry");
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

  const slot = nextSlot(draft);
  // With nobody to pick, each place's name field is already open (#100). After
  // the first name is in, the next field takes the focus, ready for typing.
  const typedOne = draft.slots.some((p) => p !== null && p.kind !== "me");
  const nameField =
    nobodyToPick && slot !== -1 ? (
      <OpenNameField key={slot} autoFocus={typedOne} isTaken={isTaken} onPick={pick} />
    ) : null;
  const scoreTeam = nextScoreTeam(draft);
  const finished = isFinished(draft);
  const tie = winner(draft) === "tie";

  let body: React.ReactNode;
  if (!prefsLoaded) {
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
            if (saved.matchesToRating > 0 && !wereSlidesSeen()) {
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
          scheme={scheme}
          layout={layout}
          onEvent={() => setSheet("event")}
          onLayout={flipLayout}
          onType={() => setView("type")}
          onScheme={flipScheme}
        />
        {canRecordForOthers && <RecordingForLine value={recordingFor} onChange={chooseRecordingFor} />}

        {finished ? (
          <FinishedMatch
            draft={draft}
            onClearSlot={(s) => change((d) => clearSlot(d, s))}
            onClearScore={clearScoreOf}
          />
        ) : layout === "tray" ? (
          <TrayView
            draft={draft}
            pool={pool}
            scoreTeam={scoreTeamFor(draft, scoreFocus)}
            onPick={pick}
            onSearch={() => setSheet("search")}
            nameField={nameField}
            onRoster={openRoster}
            onClearSlot={(s) => change((d) => clearSlot(d, s))}
            onScoreBox={clearScoreOf}
            onScore={(v) => {
              const team = scoreTeamFor(draft, scoreFocus);
              if (team !== null) enterScore(team, v);
            }}
          />
        ) : (
          <>
            <SummaryLine draft={draft} onClear={(s) => change((d) => clearSlot(d, s))} />
            {slot !== -1 ? (
              <>
                <Question
                  text={nameQuestion(draft)!.question}
                  hint={nameQuestion(draft)!.hint}
                  action={openRoster && <RosterLink onClick={openRoster} />}
                />
                {nameField ?? (
                  <div className="grid grid-cols-2 gap-[9px]">
                    {pool.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        className={bigTile}
                        onClick={() => pick({ kind: "player", id: p.id, name: p.displayName })}
                      >
                        {p.displayName}
                      </button>
                    ))}
                    <button type="button" className={searchTile} onClick={() => setSheet("search")}>
                      Search or add
                    </button>
                  </div>
                )}
              </>
            ) : (
              scoreTeam !== null && (
                <>
                  <Question
                    text={`What did ${teamNames(draft, scoreTeam)} score?`}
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
                  <ScorePad
                    team={teamNames(draft, scoreTeam)}
                    onScore={(v) => enterScore(scoreTeam, v)}
                  />
                </>
              )
            )}
          </>
        )}
      </>
    );
  }

  const showFooter = prefsLoaded && view === "entry" && (finished || firstMatch);

  return (
    <div className="enter-screen flex h-full flex-col bg-(--em-bg) text-(--em-ink)" data-scheme={scheme}>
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
              <p>{duplicate.text}</p>
              <Link href={`/match/${duplicate.id}`} className="underline">
                View existing match
              </Link>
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
                  onClick={() => submit(true)}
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
          {!finished ? null : tie || duplicate || submitting || event === undefined ? (
            <button type="button" className={offButton} disabled>
              {submitting ? "Saving…" : "Submit Match"}
            </button>
          ) : (
            <button type="button" className={primaryButton} onClick={() => submit()}>
              Submit Match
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
          yourMatchesToday={yourToday && yourToday.event === event ? yourToday.count : 0}
          onSwitch={keepEvent}
          onMoved={(to) => {
            keepEvent(to);
            fetchForEvent(to); // their Players have joined its Roster
          }}
          onRosterChange={(players) => {
            if (!event) return;
            rosterGen.current++; // newer than anything still loading
            setLoadedRoster({ event, players });
          }}
          onCurrentDeleted={dropEvent}
          onClose={() => setSheet(null)}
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

// ---------------------------------------------------------------------------
// Parts
// ---------------------------------------------------------------------------

/** One row that never wraps: the Event, the Steps/Tray pill, Type-or-photo, and light/dark. */
function TopLine({
  event,
  scheme,
  layout,
  onEvent,
  onLayout,
  onType,
  onScheme,
}: {
  /** Null for No Event, undefined while the default is loading. */
  event: string | null | undefined;
  scheme: Scheme;
  layout: Layout;
  onEvent: () => void;
  onLayout: () => void;
  onType: () => void;
  onScheme: () => void;
}) {
  const eventText = event === undefined ? "…" : (event ?? "No Event");
  return (
    <div className="flex min-h-10 items-center gap-2">
      <button
        type="button"
        onClick={onEvent}
        aria-label={`Event: ${eventText}. Change Event`}
        className="flex min-h-10 min-w-0 flex-1 items-center gap-1.5 overflow-hidden text-[15px] font-semibold whitespace-nowrap"
      >
        <PinIcon />
        <span className="truncate">{eventText}</span>
        <span aria-hidden="true">▾</span>
      </button>
      <button
        type="button"
        onClick={onLayout}
        aria-label={layout === "steps" ? "Layout: Steps. Switch to Tray" : "Layout: Tray. Switch to Steps"}
        className="inline-flex flex-none items-center gap-[5px] rounded-full border-2 border-(--em-line) px-2.5 py-1.5 text-[13px] font-semibold whitespace-nowrap"
      >
        {layout === "steps" ? <StepsIcon /> : <TrayIcon />}
        {layout === "steps" ? "Steps" : "Tray"}
      </button>
      <button
        type="button"
        onClick={onType}
        aria-label="Type or photo a round"
        className="inline-flex flex-none items-center gap-1.5 rounded-full border-2 border-(--em-line) px-2.5 py-1.5"
      >
        <PencilIcon />
        <CameraIcon />
      </button>
      <button
        type="button"
        onClick={onScheme}
        aria-label={scheme === "dark" ? "Switch to light" : "Switch to dark"}
        className="grid h-[38px] w-[38px] flex-none place-items-center rounded-full border-2 border-(--em-line)"
      >
        {scheme === "dark" ? <SunIcon /> : <MoonIcon />}
      </button>
    </div>
  );
}

function RecordingForLine({ value, onChange }: { value: RecordingFor; onChange: (v: RecordingFor) => void }) {
  const option = (v: RecordingFor, label: string) => (
    <button
      type="button"
      aria-pressed={value === v}
      onClick={() => value !== v && onChange(v)}
      className={["px-4 py-1.5 font-bold", value === v ? "bg-(--em-ink) text-(--em-bg)" : ""].join(" ")}
    >
      {label}
    </button>
  );
  return (
    <div className="flex items-center justify-between gap-2 text-[15px] font-semibold">
      <span>Recording for</span>
      <div role="group" aria-label="Recording for" className="inline-flex overflow-hidden rounded-xl border-2 border-(--em-line)">
        {option("me", "Me")}
        {option("others", "Others")}
      </div>
    </div>
  );
}

/** "Sam & ? vs ? & ?": the Match so far. Tapping a filled name clears it. */
function SummaryLine({ draft, onClear }: { draft: Draft; onClear: (slot: number) => void }) {
  const name = (slot: number) => {
    const p = draft.slots[slot];
    if (!p) return <i className="text-(--em-act-text) not-italic">?</i>;
    if (isFixed(draft, slot)) return <span>{p.name}</span>;
    return (
      <button type="button" className="underline underline-offset-3" aria-label={`Clear ${p.name}`} onClick={() => onClear(slot)}>
        {p.name}
      </button>
    );
  };
  return (
    <div
      data-testid="match-summary"
      className="flex flex-wrap items-center justify-center gap-x-1.5 gap-y-1 rounded-[18px] border-2 border-(--em-line) px-3 py-1.5 text-[15px] font-semibold"
    >
      {name(0)}&amp;{name(1)}
      <span className="font-medium text-(--em-sub)">vs</span>
      {name(2)}&amp;{name(3)}
    </div>
  );
}

/** Slightly smaller on a narrow phone, so "Who's your partner?" fits on one line beside its action. */
function Question({ text, hint, action }: { text: string; hint: React.ReactNode; action?: React.ReactNode }) {
  return (
    <>
      <div className="mt-1 flex items-baseline justify-between gap-2">
        <h2 className="text-[26px] min-[390px]:text-[28px] leading-[1.1] font-extrabold tracking-tight">{text}</h2>
        {action}
      </div>
      {hint && <p className="-mt-1 text-[15px] text-(--em-sub)">{hint}</p>}
    </>
  );
}
