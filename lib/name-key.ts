/**
 * Names compared ignoring case and extra spaces: Events (the unique
 * "Event"."nameKey"), Players and new names. The Event migration's backfill
 * writes the same key in SQL.
 */

/** A name as stored: trimmed, inner spaces collapsed. */
export function normaliseName(name: string): string {
  return name.trim().replace(/\s+/g, " ");
}

/** The key two spellings of one name share. */
export function nameKey(name: string): string {
  return normaliseName(name).toLowerCase();
}
