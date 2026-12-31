// What Enter Match loads for its pickers: the recent Players, and the Event's
// Roster and your Matches in it today. The latest request wins.

import { useCallback, useRef, useState } from "react";
import type { RosterPlayer } from "@/lib/services/roster";
import type { TodaysMatch } from "@/lib/services/todays-matches";

export interface RecentPlayer {
  id: string;
  displayName: string;
}

export interface Recent {
  players: RecentPlayer[];
  canRecordForOthers: boolean;
  /** For Recording for Others. */
  othersPlayers: RecentPlayer[];
  /** They couldn't be loaded, so the Club may well have names. */
  failed?: boolean;
  /** A New Player: with no layout picked on the phone, Enter Match starts on Court (#151). */
  newPlayer?: boolean;
}

/** The recent Players, and Recording for Others: null until loaded. */
export function useRecentPlayers() {
  const [recent, setRecent] = useState<Recent | null>(null);
  const fetchRecentPlayers = useCallback(() => {
    fetch("/api/players/recent")
      .then((r) => r.json())
      .then((data: Partial<Recent>) =>
        setRecent({
          players: data.players ?? [],
          canRecordForOthers: data.canRecordForOthers ?? false,
          othersPlayers: data.othersPlayers ?? [],
          newPlayer: data.newPlayer === true,
        }),
      )
      .catch(() =>
        setRecent((old) => old ?? { players: [], canRecordForOthers: false, othersPlayers: [], failed: true }),
      );
  }, []);

  return { recent, fetchRecentPlayers };
}

/** The Event's Roster, and your Matches in it today (Today's Matches, #146), for the Event in use. */
export function useEventLists() {
  const [loadedRoster, setLoadedRoster] = useState<{ event: string; players: RosterPlayer[] } | null>(null);
  const [yourToday, setYourToday] = useState<{ event: string | null; matches: TodaysMatch[] } | null>(null);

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
    fetch(`/api/matches/today${forEvent === null ? "" : `?event=${encodeURIComponent(forEvent)}`}`)
      .then((r) => r.json())
      .then((data: { matches?: TodaysMatch[] }) => {
        if (gen === yourTodayGen.current) setYourToday({ event: forEvent, matches: data.matches ?? [] });
      })
      .catch(() => {}); // then nothing is offered or counted
  }, []);

  /** Reads what belongs to the Event in use: on choosing it, and once Matches are saved or moved to it. */
  const fetchForEvent = useCallback(
    (forEvent: string | null) => {
      if (forEvent) fetchRoster(forEvent);
      fetchYourToday(forEvent);
    },
    [fetchRoster, fetchYourToday],
  );

  /** The Roster as changed on the Event sheet: newer than anything still loading. */
  const replaceRoster = useCallback((forEvent: string, players: RosterPlayer[]) => {
    rosterGen.current++;
    setLoadedRoster({ event: forEvent, players });
  }, []);

  /** Undone Matches (#149) leave Today's Matches at once, ahead of anything still loading. */
  const dropFromToday = useCallback((ids: string[]) => {
    yourTodayGen.current++;
    setYourToday((old) => old && { ...old, matches: old.matches.filter((m) => !ids.includes(m.id)) });
  }, []);

  return { loadedRoster, replaceRoster, yourToday, fetchForEvent, dropFromToday };
}
