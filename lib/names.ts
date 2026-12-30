// Names people type for themselves: a new Account's name (#56) and a Guest's
// name on joining (#60), and a Club's name (#83).

export const MAX_NAME_LENGTH = 50;

/** What's said when a typed Nickname can't be used (#128). */
export const NICKNAME_RULE = `Enter a nickname, up to ${MAX_NAME_LENGTH} characters.`;

/** A Club's name (#83): long enough for "<a full name>'s games 2". */
export const MAX_CLUB_NAME_LENGTH = 60;

/** What's said when a Club's name can't be used. */
export const CLUB_NAME_RULE = `Enter the Club's name, up to ${MAX_CLUB_NAME_LENGTH} characters.`;

/** A typed name with its spaces tidied, or null when it can't be used. */
export function tidyName(raw: unknown, max = MAX_NAME_LENGTH): string | null {
  if (typeof raw !== "string") return null;
  const name = raw.trim().replace(/\s+/g, " ");
  return name && name.length <= max ? name : null;
}

/** "Jo, Sam and Alex": a list read out in a sentence. */
export function andList(parts: string[]): string {
  return parts.length <= 1 ? (parts[0] ?? "") : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}

/**
 * The first letters of a name's first two words, such as "RC" for Riley Chen, skipping anything
 * that isn't a letter or digit; null with nothing to use.
 */
export function initialsOf(name: string | null | undefined): string | null {
  const firsts = (name ?? "")
    .split(/\s+/)
    .map((word) => word.match(/[\p{L}\p{N}]/u)?.[0])
    .filter((first): first is string => Boolean(first))
    .slice(0, 2);
  return firsts.length > 0 ? firsts.join("").toUpperCase() : null;
}
