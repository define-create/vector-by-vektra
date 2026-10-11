# PRD: UX Improvements — Podium Ties, Sticky Event Tag, Recent-Player Chip Order

## 1. Introduction / Overview

Three small UX problems, each on a screen players use at every session:

1. **Stats → Events: the podium hides tied players.** The podium shows the first three rows of the leaderboard, and ranks are numbered sports-style (1, 2, 2, 2, 5). When players are still tied after the head-to-head tiebreak, a three-way tie for second puts the second tied player on the bronze step labelled "Silver", drops the third tied player, and leaves no Bronze (the next player is 5th).

   *Correction (2026-10-11, after checking the data read-only):* the 2026-10-11 event that prompted this was **not** such a tie. PaulD, Stone and Travis all went 4W-2L, but the existing head-to-head tiebreak separated them: PaulD 3 head-to-head wins (+3 points), Stone 1 (+2), Travis 1 (−2). The podium correctly showed Joel, PaulD and Stone. The user chose to **keep the head-to-head tiebreak** (option C of: same record = tie / same wins = tie / keep head-to-head). So this fix applies only to players head-to-head cannot separate; the 2026-10-11 event looks the same after it.
2. **Match: the event tag resets after every match.** After "Enter another match", the tag always goes back to the standard default (`10/11 · Almir`). A player who typed a custom event name ("Fall Classic") has to retype it or re-pick it for every match of the evening.
3. **Match: recent-player chips are not ordered by recency.** The server returns up to 5 recent partners and 5 recent opponents as two separate lists. The screen shows all partners first, then the opponents. So someone you played against an hour ago appears after a partner from three weeks ago. The original redesign PRD ([prd-enter-player-selection-redesign.md](prd-enter-player-selection-redesign.md), requirement 2) already required most-recent-first; the way the two lists are merged broke it.

**Goal:** Make the podium show every tied player, make the event tag carry over for the rest of the day, and make the chip strip show the people you just played with first.

---

## 2. Goals

1. Every player who finishes in the top three places of an event appears on the podium, including all tied players.
2. The podium and the leaderboard table always agree on each player's place.
3. A player entering several matches on the same day sets the event tag once, not once per match.
4. The chip strip lists players strictly by how recently the user played with or against them, so the people from today's session come first.
5. Admins entering matches on behalf of others get chips for the players they recently entered.

---

## 3. User Stories

**As a player looking at an event,** I want to see everyone who tied for a podium place, so a three-way tie for second doesn't leave two of us off the podium.

**As the player right behind a three-way tie for Silver,** I want to get Bronze, because only Gold and Silver finished ahead of me.

**As a player entering matches at a tournament,** I want the event name I typed on my first match to be pre-filled on my next matches today, so I don't retype it every time.

**As a player in a group of 4–6 regulars,** I want the people I just played with and against to be the first chips, so I can enter the next match with a few taps.

**As an admin entering a whole tournament for others,** I want the chips to include the players from the matches I just entered, not only the players from matches I played in.

---

## 4. Functional Requirements

### 4.1 — Event ranking: shared places, dense numbering

Ranking today lives in `rankPlayers()` in [lib/services/events.ts](../lib/services/events.ts). The sort and tiebreakers stay exactly as they are (wins → head-to-head wins → head-to-head point difference → shared place). Only the place **numbering** changes.

1. Places **must** use dense numbering: each distinct finishing level is one place higher than the level before it, no matter how many players share the level above.
   - Example: Joel 1; Paul, Stone and Travis still tied after head-to-head, so 2, 2, 2; Almir **3** (today Almir gets 5).
   - Example with a tiebreak split: four players tied on wins; the head-to-head tiebreak separates Ann from the other three, who stay tied. If the group starts at place 2, Ann is 2 and the other three are 3. The next group starts at 4.
2. Each `EventPlayer` **must** carry a new boolean field `tied`: `true` when at least one other player has the same place, otherwise `false`.
3. The comment above `rankPlayers()` ("two tied 2nds means next player is 4th") **must** be updated to describe dense numbering.
4. `rankPlayers()` **must** be exported so it can be unit-tested.

### 4.2 — Podium shows every tied player

Component: [components/events/Podium.tsx](../components/events/Podium.tsx).

5. `Podium` **must** take the full leaderboard instead of the first three rows. Replace the `top3` prop with `players: EventPlayer[]`.
6. The podium **must** group players by place: the Gold step shows every player with place 1, Silver every player with place 2, Bronze every player with place 3. The medal label on each step comes from the step (Gold/Silver/Bronze), never from the player's rank.
7. Each step **must** show up to **3** players. Each player shows their name and their own win–loss record (tied players have the same wins but can have different losses).
8. When a step has more than 3 players, it **must** show the first 3 and then a "+N more" line, where N is the number of players not shown. The full list is in the leaderboard table below the podium.
9. When fewer than three places exist (for example, everyone is tied for Gold, or only two distinct levels exist), the missing steps **must** render empty, as they do today.
10. Both consumers **must** be updated to pass the full leaderboard:
    - [components/stats/EventsTab.tsx:73](../components/stats/EventsTab.tsx#L73)
    - [app/admin/tournament/page.tsx:89](../app/admin/tournament/page.tsx#L89)

### 4.3 — Leaderboard table marks ties

Component: [components/events/LeaderboardTable.tsx](../components/events/LeaderboardTable.tsx).

11. The place column **must** show `T` before the number when the player is tied (`player.tied === true`): `1, T2, T2, T2, 3`.
12. The place column **must** be widened from `w-6` to `w-8` so `T10` fits without overlapping the name.

### 4.4 — The event tag carries over for the rest of the day

Screen: [app/(tabs)/enter/page.tsx](../app/(tabs)/enter/page.tsx). API: [app/api/tags/route.ts](../app/api/tags/route.ts).

13. **Definition: "today's tag".** It is the tag of the most recently created match that meets all of these:
    - entered by the signed-in user (`enteredByUserId`);
    - the signed-in user's own player is one of its participants (this keeps admin-mode entries for other people out);
    - not voided;
    - created today, where "today" starts at midnight club time (America/New_York).

    If that match has no tag, or no such match exists, today's tag is empty.
14. `GET /api/tags` **must** return a new field `todayTag: string | null` alongside the existing `tags` list.
15. A new helper `startOfClubDay(now: Date): Date` **must** return the UTC instant of the most recent midnight in America/New_York, handling daylight-saving changes correctly. Put it in a new file `lib/time/club-day.ts` together with `CLUB_TIME_ZONE = "America/New_York"`. The project has no date library; use `Intl.DateTimeFormat` with the `timeZone` option. (The Seasons feature will reuse this helper.)
16. In normal mode, the Match screen's default tag **must** be today's tag when it is not empty, and the standard default (`MM/DD · Name`) otherwise. In admin mode, the default tag stays empty, as today.
17. The carry-over **must** work the same whether the user typed a new tag or picked an existing one from the suggestions.
18. After a successful submit in normal mode, the screen **must** update today's tag immediately from the tag it just submitted (trimmed, with runs of whitespace collapsed to one space, matching the server's sanitizing in [app/api/matches/route.ts:226](../app/api/matches/route.ts#L226)). It must not wait for the `/api/tags` re-fetch, so "Enter another match" always shows the new default.
19. While the user has not edited the tag field (`tagTouched` is false), the field **must** always show the current default, including when the default arrives after the page has loaded. Today the prefill effect only runs while the field is empty, so a `todayTag` that arrives after the standard default was already filled in would be ignored. This must be fixed.
20. The existing "select all on first focus" behaviour must keep working with a carried-over tag, so one tap and typing replaces it.
21. If the user clears the tag (✕ or "- close") and submits a match with no tag, the next match falls back to the standard default (requirement 13: the latest match has no tag, so today's tag is empty).

### 4.5 — Chips ordered by recency

API: [app/api/players/recent/route.ts](../app/api/players/recent/route.ts). Screen: [app/(tabs)/enter/page.tsx](../app/(tabs)/enter/page.tsx).

22. The ordering logic **must** live in a pure function (suggested: `orderRecentPlayers(matches, myPlayerId)` in `lib/recent-players.ts`) so it can be unit-tested without a database.
23. **Ordering.** Walk matches newest first, sorted by `matchDate` descending, then `createdAt` descending. For each match, add players not already in the list, skipping the user's own player. Stop at **10** distinct players.
24. **Order within one match.** For matches the user played in: the user's partner first, then the two opponents. For matches the user entered for others (admin list only, see below): Team 1's players, then Team 2's. This way, tapping the chips left to right recreates the last line-up in the fill order the screen already uses (Partner → Opponent 1 → Opponent 2; in admin mode Team 1 P1 → P2 → Team 2 P1 → P2).
25. The API response **must** change from `{ partners, opponents }` to:
    - `players`: the recency list built from matches the user **played in** (not voided). Used in normal mode.
    - `adminPlayers`: returned **only** when the signed-in user's role is `admin`. The recency list built from matches the user played in **or entered** (`enteredByUserId`), not voided. Used in admin mode.
26. Scanning the latest **30** matches per list is enough to find 10 distinct players and keeps the query small. Each player entry keeps today's fields: `id`, `displayName`, `rating`, `claimed`, `matchCount`.
27. The Match screen **must** use `players` in normal mode and `adminPlayers` in admin mode, with no further merging or re-sorting. Remove the `recentPartners` / `recentOpponents` state and the merge in `recentAll`.
28. The list **must** still be re-fetched after each successful submit (already done by `fetchRecentPlayers()`), so a match entered a minute ago moves its players to the front.
29. Players already placed in a slot are still hidden from the strip, and the fill order from [lib/chip-order.ts](../lib/chip-order.ts) is unchanged.

---

## 5. Non-Goals (Out of Scope)

- Changing how event places are decided. The wins → head-to-head → point-difference rules stay as they are; the user confirmed on 2026-10-11 to keep the head-to-head tiebreak rather than treat the same record as a tie.
- Carrying the tag over in admin mode. The admin-mode tag stays empty by default.
- A "keep no tag" memory: clearing the tag affects only the match being entered (requirement 21).
- A hint or label on a carried-over tag (e.g. "Same as your last match").
- Changing the number of chips: 10 stays.
- Showing the signed-in user as a chip in admin mode.
- Changing the tag suggestions under the tag field (still the 5 most recent tags).
- Any change to ratings, Seasons, or the nightly recompute.

---

## 6. Design Considerations

- **Podium layout.** Keep today's three-column layout (Silver · Gold · Bronze) and step heights. Names stack vertically above each step: name in `text-sm font-semibold text-zinc-100`, record below it in `text-xs text-zinc-400`, with a small gap between players. "+N more" uses `text-xs text-zinc-500`. The name area is bottom-aligned (as today), so the steps stay level when one column has more names than another. Long names should wrap, not truncate, inside the column.
- **Leaderboard table.** `T2` uses the same style as the place number today (`text-sm tabular-nums text-zinc-500`).
- **Tag field.** No new UI. A carried-over tag looks exactly like the standard default does today, with no hint or label explaining where it came from.
- **Chip strip.** No visual change; only the order changes.

---

## 7. Technical Considerations

- **Who else uses the podium and table.** The Admin → Tournament page shares `Podium`, `LeaderboardTable` and `getEventData`, so it gets the fix automatically once requirement 10 is done. The Seasons plan (not yet built) also plans to reuse both components; its standings are ranked by rating, so ties are rare, but it will need to pass `tied` and the full list.
- **Cached event data.** `getEventData` is wrapped in `unstable_cache` with a 60-second fallback, so any stale data from before the deploy clears within a minute. No cache-key change is needed.
- **Chip API consumers.** The only consumer of `/api/players/recent` is the Match screen and its test ([app/(tabs)/enter/page.test.tsx](../app/(tabs)/enter/page.test.tsx)), so the response shape can change without a compatibility layer. Update the test's fetch mock (`{ partners, opponents }` → `{ players, adminPlayers }`).
- **Participant order.** `MatchParticipant` has no position field, so the order of two players on the same team is not defined. Pick a stable order (for example by participant `id`) so the strip doesn't shuffle between loads.
- **Admin role on the server.** Check the role from the server session (`session.user.role === "admin"`), never from a query parameter, before returning `adminPlayers`.
- **Tag "today" on the server.** Vercel servers run in UTC. Evening games in New York are after midnight UTC, which is why "today" must be computed in club time with the new helper, not with `new Date().setHours(0)`.

### Tests

- `lib/services/events.test.ts` (new), for `rankPlayers()`:
  - a three-way tie for 2nd that head-to-head cannot separate: 1, 2, 2, 2, 3, with `tied` true for the three 2s only;
  - players with the same record whom head-to-head does separate (as at the 2026-10-11 event) get distinct places and `tied` false;
  - a tiebreak that splits a group: places stay dense;
  - everyone tied: everyone is place 1 and `tied`;
  - no ties: 1, 2, 3, … and `tied` false for everyone.
- `lib/time/club-day.test.ts` (new):
  - 9 pm New York time returns the same day's midnight, not the next day's;
  - 1 am UTC (still the previous evening in New York) returns the previous day's midnight;
  - both daylight-saving change days (2026-03-08 and 2026-11-01) return the correct midnight.
- `lib/recent-players.test.ts` (new):
  - a player from today's match comes before a partner from three weeks ago;
  - within a match: partner, then opponents;
  - duplicates are removed and the list stops at 10;
  - the user's own player never appears;
  - admin list: players from a match the admin entered but didn't play in are included, Team 1 before Team 2.
- `app/(tabs)/enter/page.test.tsx` (update), add:
  - a `todayTag` from `/api/tags` pre-fills the tag field, including when it arrives after the standard default was filled;
  - after submitting with a custom tag and pressing "Enter another match", the field shows that tag;
  - in admin mode the tag field starts empty and the strip shows `adminPlayers`.

---

## 8. Success Metrics

There is no analytics in the app, so success is checked manually after release:

1. On the first event where players stay tied after head-to-head, every tied player appears on their podium step and the table shows `T` ranks with no gaps (e.g. 1, T2, T2, T2, 3). The 2026-10-11 event, where head-to-head separates the 4W-2L players, is unchanged: Joel, PaulD, Stone on the podium and 1, 2, 3, 4 in the table.
2. At the next session, a player who sets a custom event tag on the first match sees it pre-filled on every following match that day, including after closing and reopening the app.
3. At the next session, after the first match, the first chips on the Match screen are the players from that match.
4. All new and updated tests pass; the full `npx jest` suite shows no new failures; `npm run build` passes.

---

## 9. Open Questions

None. Both earlier questions were decided on 2026-10-11:

1. **Tag hint:** no hint. A carried-over tag looks the same as the standard default.
2. **Chip count:** 10 chips. A 6-player group fills the first 5, leaving room for less frequent players.
