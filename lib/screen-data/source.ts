// The screens' data source (#73): every database read behind the screens the
// demo shows (Home, the Leaderboards, Events and Podiums, Trajectory and
// Projections) goes through a ScreenSource. The screens' own logic (ranking,
// Ratings history, Projections) runs on what it returns, whichever source it
// is. databaseSource reads the database; the demo (#74) adds a source that
// reads invented data from a static file.
//
// Each method returns rows in the shape the screens already use, so moving a
// screen onto the source changes nothing it shows.
//
// Left out on purpose: what only an Account's own screens read, which the
// demo never shows: the new-Player examples, the Disputes card and "Recorded
// for you". The demo has no Disputes and no Claims (#74), so its
// disputedMatchIds is always empty.

import type { ShownBadge } from "@/lib/services/honours";
import type { Prisma } from "@/app/generated/prisma/client";
import type { CommandFilter } from "@/lib/services/command";
import type { EditableMatchRow } from "@/lib/services/editable-matches";

// ---------------------------------------------------------------------------
// Row shapes
// ---------------------------------------------------------------------------

export interface GameRow {
  team1Score: number;
  team2Score: number;
}

/** A Match with its Players' names and its Games: Events and the Club on Home. */
export interface NamedMatchRow {
  id: string;
  matchDate: Date;
  participants: { playerId: string; team: number; player: { displayName: string } }[];
  games: GameRow[];
}

export interface PlayerRating {
  id: string;
  displayName: string;
  rating: number;
}

/** One of a Player's Matches, from their side, with its Games: Trajectory. */
export interface ParticipationWithGames {
  matchId: string;
  team: number;
  match: { id: string; matchDate: Date; createdAt: Date; games: GameRow[] };
}

export interface SnapshotRow {
  matchId: string;
  rating: number;
}

export type TrajectoryWindow = { lastMatches: number } | { since: Date };

// Shapes taken straight from today's queries, so the screens' logic is unchanged.

export type PlayerRow = Prisma.PlayerGetPayload<object>;

export type ProjectionSnapshot = Prisma.RatingSnapshotGetPayload<{
  select: { matchId: true; matchDate: true; rating: true; effectiveK: true; expectedScore: true; runId: true; playerId: true };
}>;

export type ProjectionMatch = Prisma.MatchGetPayload<{
  include: { participants: { select: { playerId: true; team: true } }; games: true };
}>;

export type AccountSummary = Prisma.UserGetPayload<{ select: { emailVerifiedAt: true; displayName: true } }>;

/** One of a Player's Matches for Home: names, Games and their Rating after it. */
export type HomeParticipation = Prisma.MatchParticipantGetPayload<{
  include: {
    match: {
      include: {
        participants: { include: { player: { select: { id: true; displayName: true } } } };
        games: true;
        ratingSnapshots: true;
      };
    };
  };
}>;

export type HomeSnapshot = Prisma.RatingSnapshotGetPayload<object>;

/** One of a Player's Matches with everyone's current Rating: the upcoming probability. */
export type ParticipationWithRatings = Prisma.MatchParticipantGetPayload<{
  include: {
    match: {
      include: { participants: { select: { playerId: true; team: true; player: { select: { rating: true } } } } };
    };
  };
}>;

export type CommunityStatsRow = Prisma.CommunityStatsGetPayload<object>;

/** One of a Player's Matches with who played: the recent opponents before a Projection. */
export type ParticipationWithPlayers = Prisma.MatchParticipantGetPayload<{
  include: {
    match: {
      include: {
        participants: {
          include: {
            player: {
              select: {
                id: true;
                displayName: true;
                rating: true;
                claimed: true;
                optOutPredictions: true;
                _count: { select: { matchParticipants: true } };
              };
            };
          };
        };
      };
    };
  };
}>;

/** A Player found by name in the Player picker. */
export type PlayerSearchRow = Prisma.PlayerGetPayload<{
  select: {
    id: true;
    displayName: true;
    rating: true;
    claimed: true;
    optOutPredictions: true;
    _count: { select: { matchParticipants: true } };
  };
}> & {
  /** Their latest Match in the Club, to tell same-name Players apart (#80). */
  lastPlayed: { at: Date; event: string | null } | null;
  /** In a merge review no Admin has decided yet (#80). */
  waitingMerge: boolean;
};

/** The same, with their win rate and their last Match's date. */
export type PlayerSearchStatsRow = PlayerSearchRow & {
  winPct: number | null;
  matchParticipants: { match: { matchDate: Date } }[];
};

export interface PlayerSearch {
  query: string;
  unclaimedOnly: boolean;
}

// ---------------------------------------------------------------------------
// The source
// ---------------------------------------------------------------------------

export interface ScreenSource {
  // --- Every screen ---

  /** The Club's name, for the header and the Club on Home. */
  clubName(clubId: string): Promise<string | null>;

  // --- Events and Podiums, and the Club on Home ---

  /** The Event and date of each Match that has one and isn't Void, newest first; only this Player's if given. */
  taggedMatches(playerId?: string): Promise<{ tag: string | null; matchDate: Date }[]>;
  /** The same for the Matches this Account recorded: Home's filter. */
  taggedMatchesRecordedBy(userId: string): Promise<{ tag: string | null; matchDate: Date }[]>;

  // --- The Player picker ---

  /** Up to 10 Players whose name contains the query, by name. */
  searchPlayers(search: PlayerSearch): Promise<PlayerSearchRow[]>;
  /** The same, with their win rate and last Match. */
  searchPlayersWithStats(search: PlayerSearch): Promise<PlayerSearchStatsRow[]>;
  /** Which of these Players played a Match that isn't Void with this Account's Player. */
  playedWithAccount(userId: string, playerIds: string[]): Promise<Set<string>>;

  /** An Event's Matches that aren't Void, newest first. */
  eventMatches(tag: string): Promise<NamedMatchRow[]>;
  /** The Badges each Player shows in this Club, in the list's order (#90). */
  badgesShown(playerIds: string[]): Promise<Map<string, ShownBadge[]>>;
  /** Players' current Ratings, merged or removed Players included. */
  playerRatings(ids: string[]): Promise<PlayerRating[]>;
  /** A Club's most recent Matches that aren't Void, newest first. */
  recentClubMatches(clubId: string, take: number): Promise<NamedMatchRow[]>;
  /** The Event of a Club's most recent Match that has one. */
  latestClubEvent(clubId: string): Promise<{ tag: string; matchDate: Date } | null>;

  // --- Trajectory ---

  /** The Player of an Account, or of the demo's viewer. */
  playerOfAccount(userId: string): Promise<PlayerRow | null>;
  /** A Player's Matches that aren't Void in the window, newest first. */
  trajectoryMatches(playerId: string, window: TrajectoryWindow): Promise<ParticipationWithGames[]>;
  /** The Player's Rating after each of these Matches. */
  ratingsAfter(playerId: string, matchIds: string[]): Promise<SnapshotRow[]>;

  // --- Home ---

  /** The Account's verified-email state and display name. */
  accountSummary(userId: string): Promise<AccountSummary | null>;
  /** A Player's Matches that aren't Void in the filter, newest first. */
  homeMatches(playerId: string, filter?: CommandFilter): Promise<HomeParticipation[]>;
  /** A Player's 20 most recent Rating snapshots in the filter, newest first. */
  homeSnapshots(playerId: string, filter?: CommandFilter): Promise<HomeSnapshot[]>;
  /** Matches that aren't Void this Account recorded since then, newest first. The demo has none. */
  matchesRecordedSince(userId: string, since: Date): Promise<EditableMatchRow[]>;
  /** A Player's 20 most recent Matches that aren't Void, with everyone's current Rating. */
  recentMatchesWithRatings(playerId: string): Promise<ParticipationWithRatings[]>;
  /** The Ratings across every Player, kept up to date by each recompute. */
  communityStats(): Promise<CommunityStatsRow | null>;

  // --- Projections ---

  /** These Players, if none was merged or removed. */
  players(ids: string[]): Promise<PlayerRow[]>;
  /** All of a Player's Rating snapshots, oldest first. */
  projectionSnapshots(playerId: string): Promise<ProjectionSnapshot[]>;
  /** A Player's 50 most recent Matches that aren't Void, with who played. */
  recentMatchesWithPlayers(playerId: string): Promise<ParticipationWithPlayers[]>;
  /** All of a Player's Matches that aren't Void, newest first. */
  projectionMatches(playerId: string): Promise<ProjectionMatch[]>;

  /** Matches this viewer may see marked Disputed. The demo has none. */
  disputedMatchIds(userId: string): Promise<Set<string>>;
}
