/** "1 Match", "14 Matches": a count of Matches, with the glossary's capital M. */
export function matchesLabel(count: number): string {
  return `${count} Match${count === 1 ? "" : "es"}`;
}
