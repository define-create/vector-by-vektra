// Names people type for themselves: a new Account's name (#56) and a Guest's
// name on joining (#60), and a Club's name (#83).

export const MAX_NAME_LENGTH = 50;

/** A Club's name (#83): long enough for "<a full name>'s games 2". */
export const MAX_CLUB_NAME_LENGTH = 60;

/** A typed name with its spaces tidied, or null when it can't be used. */
export function tidyName(raw: unknown, max = MAX_NAME_LENGTH): string | null {
  if (typeof raw !== "string") return null;
  const name = raw.trim().replace(/\s+/g, " ");
  return name && name.length <= max ? name : null;
}
