/**
 * The marks on a Player's Match rows (#140, docs/design.md › Match row): a third line for a Match
 * that needs them. A row has one mark at most, and Disputed wins over Edit.
 */

import type { LastMatch } from "@/lib/services/command";
import type { EditableMatch } from "@/lib/services/editable-matches";

/** "Edit · until midnight" on a Match the Player recorded today; Disputed while a Dispute is open. */
export type MatchMark = "edit" | "disputed";

export type MatchMarks = ReadonlyMap<string, MatchMark>;

/** No Match needs the Player: the Demo, and a list given no marks. */
export const NO_MARKS: MatchMarks = new Map();

/** A Match the Player recorded today, with when its window to edit it closes at midnight. */
export type EditWindow = Pick<EditableMatch, "id" | "expiresAt">;

/**
 * Each marked Match's mark, by Match id. A Match recorded today is marked Edit until its window
 * closes at midnight, club time; one with an open Dispute is marked Disputed.
 */
export function matchMarks({ editable, disputedIds, now }: {
  /** The Matches the Player recorded today, with when each one's window closes. */
  editable: readonly EditWindow[];
  disputedIds: Iterable<string>;
  now: Date;
}): MatchMarks {
  const marks = new Map<string, MatchMark>();
  for (const m of editable) if (new Date(m.expiresAt) > now) marks.set(m.id, "edit");
  for (const id of disputedIds) marks.set(id, "disputed");
  return marks;
}

/**
 * Recent Matches' rows: the `shown` newest, with any marked Match older than them on top, newest
 * first, while its mark lasts. `rows` are the Player's Matches, newest first.
 */
export function markedOnTop(rows: readonly LastMatch[], marks: MatchMarks, shown: number): LastMatch[] {
  const older = rows.slice(shown).filter((m) => marks.has(m.id));
  return [...older, ...rows.slice(0, shown)];
}
