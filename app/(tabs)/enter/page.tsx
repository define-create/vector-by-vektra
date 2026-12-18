"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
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
import { nameKey } from "@/lib/name-key";
import type { RosterPlayer } from "@/lib/services/roster";
import { clubDayKey } from "@/lib/time/club-day";
import { duplicateWarningText, type EarlierMatchSummary } from "@/lib/duplicate-warning";
import type { ParsedMatch } from "@/lib/import/parse-match";
import ScorePad from "@/components/enter/match/ScorePad";
import FinishedMatch from "@/components/enter/match/FinishedMatch";
import PlayerSearchSheet from "@/components/enter/match/PlayerSearchSheet";
import EventSheet from "@/components/enter/match/EventSheet";
import TypeView from "@/components/enter/match/TypeView";
import TrayView from "@/components/enter/match/TrayView";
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
}

interface Saved {
  line: string;
  event: string | null;
  matchesToday: number | null;
}

export default function EnterPage() {
  const { data: session, status: sessionStatus } = useSession();
  const sessionName = session?.user?.name?.trim() || undefined;
  const myName = sessionName ?? "Me";

  // Choices kept on the device, read once mounted (storage isn't there on the server).
  const [prefsLoaded, setPrefsLoaded] = useState(false);
  const [scheme, setScheme] = useState<Scheme>("dark");
  const [layout, setLayout] = useState<Layout>("steps");
  /** The Event chosen today: undefined until one is chosen, null for No Event. */
  const [chosenEvent, setChosenEvent] = useState<string | null | undefined>(undefined);

  /** The server's Event for a Club Day with none chosen yet: undefined until it answers. */
  const [defaultEvent, setDefaultEvent] = useState<string | null | undefined>(undefined);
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
  /** Names typed in text mode that matched no single Player, by slot. */
  const [unfound, setUnfound] = useState<Record<number, string>>({});

  const [view, setView] = useState<"entry" | "type" | "saved">("entry");
  const [sheet, setSheet] = useState<"event" | "roster" | "search" | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [duplicate, setDuplicate] = useState<{ id: string; text: string } | null>(null);
  const [saved, setSaved] = useState<Saved | null>(null);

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
      .catch(() => setRecent((old) => old ?? { players: [], canRecordForOthers: false, othersPlayers: [] }));
  }, []);

  const fetchDefaultEvent = useCallback(() => {
    fetch("/api/events/default")
      .then((r) => r.json())
      .then((data: { event?: string | null }) => {
        if (!data.event) throw new Error("no default Event");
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

  /** Fills the screen from a typed Match. A name becomes a Player only when exactly one has that name. */
  async function readTypedMatch(m: ParsedMatch) {
    const findPlayer = async (name: string): Promise<Extract<DraftPlayer, { kind: "player" }> | null> => {
      try {
        const res = await fetch(`/api/players/search?q=${encodeURIComponent(name)}`);
        const data = (await res.json()) as { players?: (RecentPlayer & { optOutPredictions?: boolean })[] };
        const same = (data.players ?? []).filter(
          (p) => !p.optOutPredictions && nameKey(p.displayName) === nameKey(name),
        );
        return same.length === 1 ? { kind: "player", id: same[0]!.id, name: same[0]!.displayName } : null;
      } catch {
        return null;
      }
    };

    const names = [...m.team1, ...m.team2];
    let next = blankDraft(recordingFor, myName);
    const missing: Record<number, string> = {};
    const firstSlot = recordingFor === "me" ? 1 : 0;
    const found = await Promise.all(names.map((n, slot) => (slot < firstSlot ? null : findPlayer(n))));
    const slots = [...next.slots] as Draft["slots"];
    found.forEach((p, slot) => {
      if (slot < firstSlot) return;
      const taken = p && slots.some((s) => s?.kind === "player" && s.id === p.id);
      if (p && !taken) slots[slot] = p;
      else missing[slot] = names[slot]!;
    });
    next = { ...next, slots };

    // The score as typed, turned round when it contradicts the verb ("lost to … 11-7").
    const { team1Score, team2Score } = m.game;
    const flip = m.outcome === "win" ? team1Score < team2Score : team1Score > team2Score;
    next = setScore(setScore(next, 0, flip ? team2Score : team1Score), 1, flip ? team1Score : team2Score);

    change(() => next);
    setUnfound(missing);
    if (m.tag) chooseEvent(m.tag);
    setView("entry");
  }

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
        body: JSON.stringify({ event, matches: [toBatchMatch(draft, keep)] }),
      });
      const data = (await res.json()) as {
        error?: string;
        message?: string;
        duplicates?: { index: number; existing?: EarlierMatchSummary & { id: string } }[];
        event?: string | null;
        eventMatchesToday?: number | null;
      };

      const existing = data.duplicates?.[0]?.existing;
      if (res.status === 409 && existing) {
        setDuplicate({ id: existing.id, text: duplicateWarningText(existing) });
        return;
      }
      if (!res.ok) {
        setSubmitError(data.message ?? data.error ?? "Something went wrong");
        return;
      }

      // The Event just used stays for the rest of the Club Day.
      // The server answers with an existing Event's own spelling.
      const savedEvent = data.event === undefined ? event : data.event;
      saveEvent(savedEvent);
      setChosenEvent(savedEvent);
      setSaved({ line: resultLine(draft) ?? "", event: savedEvent, matchesToday: data.eventMatchesToday ?? null });
      setView("saved");
      fetchRecentPlayers();
      fetchForEvent(savedEvent); // everyone recorded has joined its Roster
    } catch {
      setSubmitError("Network error — please try again");
    } finally {
      setSubmitting(false);
    }
  }

  function recordAnother() {
    setDraft(blankDraft(recordingFor, myName));
    setScoreFocus(null);
    setUnfound({});
    setSaved(null);
    setDuplicate(null);
    setSubmitError(null);
    setView("entry");
  }

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------

  // The Roster first, then recent Players. Nothing is shown until both are
  // known, so the names never move under a finger.
  const pool = useMemo(() => {
    if (!recent || (event !== null && !roster)) return [];
    const onRoster = (roster ?? []).filter((p) => recordingFor === "others" || !p.you);
    const list = recordingFor === "others" ? recent.othersPlayers : recent.players;
    return [...onRoster, ...list.filter((p) => !onRoster.some((r) => r.id === p.id))].filter((p) => !isTaken(p.id));
  }, [event, roster, recent, recordingFor, isTaken]);

  /** Opens the Roster straight from the names; null for No Event, or until it has loaded. */
  const openRoster = roster ? () => setSheet("roster") : null;

  const slot = nextSlot(draft);
  const scoreTeam = nextScoreTeam(draft);
  const finished = isFinished(draft);
  const tie = winner(draft) === "tie";
  const unfoundHint =
    slot !== -1 && unfound[slot] && !draft.slots[slot]
      ? `“${unfound[slot]}” isn't a Player here yet. Tap Search or add.`
      : null;

  let body: React.ReactNode;
  if (!prefsLoaded) {
    body = null;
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
        </div>
        <div className="flex-1" />
        <button type="button" className={primaryButton} onClick={recordAnother}>
          Record another
        </button>
        <Link href="/command" className={ghostButton}>
          Done
        </Link>
      </>
    );
  } else if (view === "type") {
    body = <TypeView othersMode={recordingFor === "others"} onBack={() => setView("entry")} onRead={readTypedMatch} />;
  } else {
    body = (
      <>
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
            hint={unfoundHint}
            scoreTeam={scoreTeamFor(draft, scoreFocus)}
            onPick={pick}
            onSearch={() => setSheet("search")}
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
                  hint={unfoundHint ?? nameQuestion(draft)!.hint}
                  action={openRoster && <RosterLink onClick={openRoster} />}
                />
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

  const showFooter = prefsLoaded && view === "entry" && finished;

  return (
    <div className="enter-screen flex h-full flex-col bg-(--em-bg) text-(--em-ink)" data-scheme={scheme}>
      <div className="flex flex-1 flex-col gap-3 overflow-y-auto px-3.5 pt-2 pb-3 leading-tight">{body}</div>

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
            <p role="alert" className="rounded-xl border-2 border-(--em-lost) px-3 py-2.5 text-[15px] font-semibold">
              {submitError}
            </p>
          ) : null}
          {tie || duplicate || submitting || event === undefined ? (
            <button type="button" className={offButton} disabled>
              {submitting ? "Saving…" : "Submit Match"}
            </button>
          ) : (
            <button type="button" className={primaryButton} onClick={() => submit()}>
              Submit Match
            </button>
          )}
        </div>
      )}

      {(sheet === "event" || sheet === "roster") && (
        <EventSheet
          current={event}
          automatic={sessionName ? autoEventName(new Date(), sessionName) : null}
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
          initialQuery={slot !== -1 ? (unfound[slot] ?? "") : ""}
          isTaken={isTaken}
          onPick={pick}
          onClose={() => setSheet(null)}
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
        aria-label="Type or photo a Match"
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
