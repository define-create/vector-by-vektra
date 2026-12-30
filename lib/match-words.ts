/** "1 Match", "14 Matches": a count of Matches, with the glossary's capital M. */
export function matchesLabel(count: number): string {
  return `${count} Match${count === 1 ? "" : "es"}`;
}

/** A Rating change as "+12" or "−10", rounded, with a real minus sign. */
export function ratingChangeLabel(change: number): string {
  const r = Math.round(change);
  return r >= 0 ? `+${r}` : `−${-r}`;
}
