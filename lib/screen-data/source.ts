// The screens' data source (#73): every database read behind the screens the
// demo shows (Home, the Leaderboards, Events and Podiums, Trajectory and
// Projections) goes through a ScreenSource. The screens' own logic (ranking,
// Ratings history, Projections) runs on what it returns, whichever source it
// is. databaseSource reads the database; the demo (#74) adds a source that
// reads invented data from a static file.
//
// Each method returns rows in the shape the screens already use, so moving a
// screen onto the source changes nothing it shows.

import type { Prisma } from "@/app/generated/prisma/client";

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

// ---------------------------------------------------------------------------
// The source
// ---------------------------------------------------------------------------

export interface ScreenSource {
  // --- Events and Podiums, and the Club on Home ---

  /** An Event's Matches that aren't Void, newest first. */
  eventMatches(tag: string): Promise<NamedMatchRow[]>;
  /** Players' current Ratings, Void or merged Players included. */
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

  // --- Projections ---

  /** These Players, if none was merged or removed. */
  players(ids: string[]): Promise<PlayerRow[]>;
  /** All of a Player's Rating snapshots, oldest first. */
  projectionSnapshots(playerId: string): Promise<ProjectionSnapshot[]>;
  /** All of a Player's Matches that aren't Void, newest first. */
  projectionMatches(playerId: string): Promise<ProjectionMatch[]>;

  /** Matches this viewer may see marked Disputed. The demo has none. */
  disputedMatchIds(userId: string): Promise<Set<string>>;
}
