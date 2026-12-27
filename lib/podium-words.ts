/** How a shared Podium (#106) words its date and size, on its page and its picture. */

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2026-12-21" as "Dec 21, 2026". The day is already the Club's, so no time zone. */
export function formatClubDay(day: string): string {
  const [year, month, date] = day.split("-").map(Number);
  return `${MONTHS[month! - 1]} ${date}, ${year}`;
}

function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** "6 Players, 12 Matches". */
export function eventSize(players: number, matches: number, joiner = ", "): string {
  return `${plural(players, "Player", "Players")}${joiner}${plural(matches, "Match", "Matches")}`;
}

/** "Dec 21, 2026 · Harbour Picklers": the Event's Club Day and its Club, if named. */
export function eventDayAndClub(snapshot: { date: string; club: string | null }): string {
  return [formatClubDay(snapshot.date), snapshot.club].filter(Boolean).join(" · ");
}
