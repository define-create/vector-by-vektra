// Names people type for themselves: a new Account's name (#56) and a Guest's
// name on joining (#60).

export const MAX_NAME_LENGTH = 50;

/** A typed name with its spaces tidied, or null when it can't be used. */
export function tidyName(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const name = raw.trim().replace(/\s+/g, " ");
  return name && name.length <= MAX_NAME_LENGTH ? name : null;
}
