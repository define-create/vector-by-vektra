# Tasks: UX Improvements — Podium Ties, Sticky Event Tag, Recent-Player Chip Order

PRD: [prd-ux-improvements-podium-tag-chips.md](prd-ux-improvements-podium-tag-chips.md)

## Relevant Files

- `lib/services/events.ts` - Event ranking (`rankPlayers`) and the `EventPlayer` type; switches to dense place numbers and adds `tied`.
- `lib/services/events.test.ts` - New. Unit tests for `rankPlayers`.
- `components/events/Podium.tsx` - Podium; takes the full leaderboard and groups players by place.
- `components/events/Podium.test.tsx` - New. Component tests for ties, "+N more" and empty steps.
- `components/events/LeaderboardTable.tsx` - Leaderboard table; shows `T2` for tied places.
- `components/events/LeaderboardTable.test.tsx` - New. Component test for the `T` prefix.
- `components/stats/EventsTab.tsx` - Stats → Events tab; passes the full leaderboard to `Podium`.
- `app/admin/tournament/page.tsx` - Admin → Tournament page; passes the full leaderboard to `Podium`.
- `lib/time/club-day.ts` - New. `CLUB_TIME_ZONE` and `startOfClubDay()`.
- `lib/time/club-day.test.ts` - New. Unit tests, including both daylight-saving change days.
- `app/api/tags/route.ts` - Tags API; adds `todayTag`.
- `lib/recent-players.ts` - New. Pure `orderRecentPlayers()` used by the recent-players API.
- `lib/recent-players.test.ts` - New. Unit tests for recency ordering.
- `app/api/players/recent/route.ts` - Recent-players API; returns `players` and, for admins, `adminPlayers`.
- `app/(tabs)/enter/page.tsx` - Match screen; uses `todayTag` for the default tag and the new chip lists.
- `app/(tabs)/enter/page.test.tsx` - Existing Match screen tests; update the fetch mocks and add tag and admin-chip cases.
- `lib/chip-order.ts` - Chip fill order. Read only; must not change.
- `app/api/matches/route.ts` - Match creation. Read only; line 226 shows how tags are sanitized.

### Notes

- Unit tests sit next to the file they test (e.g. `events.ts` and `events.test.ts`).
- Jest's default environment is `node`. Component tests must start with a `/** @jest-environment jsdom */` docblock and import `@testing-library/jest-dom`; copy the header of `components/enter/PlayerSelector.test.tsx`.
- Run one test file with `npx jest path/to/file.test.ts`. Run everything with `npx jest`.
- Baseline before this work: the full suite already has **4 failing suites / 11 failing tests** that are unrelated to this feature. "No new failures" means the count stays at that baseline.
- Do not touch the database schema. No migration is needed for this feature.
- Do not commit `mockups/vector-seasons-pilot.html` (it is git-ignored locally and contains real player data).

## Instructions for Completing Tasks

**IMPORTANT:** As you complete each task, you must check it off in this markdown file by changing `- [ ]` to `- [x]`. This helps track progress and ensures you don't skip any steps.

Example:
- `- [ ] 1.1 Read file` → `- [x] 1.1 Read file` (after completing)

Update the file after completing each sub-task, not just after completing an entire parent task.

## Tasks

- [x] 0.0 Confirm the working branch is `feature/dev` and up to date (project workflow: work on `feature/dev`, merge to `main` when ready; no separate feature branch)
  - [x] 0.1 Run `git status` and confirm the current branch is `feature/dev` with no uncommitted code changes (`.vscode/` may show as untracked; ignore it).
  - [x] 0.2 Run `git pull` so the branch matches GitHub.
  - [x] 0.3 Run `npx jest` once and write down the failing suites/tests, to confirm the baseline in the Notes above.

- [x] 1.0 Event ranking: dense place numbering and a `tied` flag (PRD 4.1, requirements 1–4)
  - [x] 1.1 In `lib/services/events.ts`, add `tied: boolean` to the `EventPlayer` interface.
  - [x] 1.2 Change `rankPlayers()` so places are dense: every distinct finishing level (a single player, or a sub-group still tied after `breakTie()`) gets the next place number, one higher than the level before it. Today the code adds `group.length` / `subGroup.length` to the rank; it must add 1 per level instead. Do not change the sort order or `breakTie()`.
  - [x] 1.3 After places are assigned, set `tied` on every player: `true` when at least one other player has the same place, otherwise `false`.
  - [x] 1.4 Replace the comment above `rankPlayers()` ("two tied 2nds means next player is 4th") with one that describes dense numbering, using the 1, 2, 2, 2, 3 example.
  - [x] 1.5 Export `rankPlayers` (and the `PlayerEntry` / `MatchRow` types it takes, if the test needs them to build fixtures).
  - [x] 1.6 Create `lib/services/events.test.ts` with these cases:
    - a three-way tie for 2nd (Joel 4 wins; Paul, Stone, Travis 3 wins each with no head-to-head separation; Almir 2 wins) gives places 1, 2, 2, 2, 3, with `tied` true only for the three 2s;
    - three players with the same record whom head-to-head separates (as at the 2026-10-11 event) get distinct places 2, 3, 4 and `tied` false (decision 2026-10-11: keep the head-to-head tiebreak);
    - a group of four tied on wins where the head-to-head tiebreak separates one player: that player gets the group's first place number, the other three share the next one, and the following group continues one higher;
    - everyone tied: everyone is place 1 and `tied` is true;
    - no ties: places 1, 2, 3 … and `tied` is false for everyone;
    - an empty player list returns an empty array.
  - [x] 1.7 Run `npx jest lib/services/events.test.ts` and make sure all cases pass.

- [x] 2.0 Podium and leaderboard table show tied players (PRD 4.2–4.3, requirements 5–12)
  - [x] 2.1 In `components/events/Podium.tsx`, replace the `top3: EventPlayer[]` prop with `players: EventPlayer[]` (the full leaderboard).
  - [x] 2.2 Inside `Podium`, build three groups: players with place 1, place 2 and place 3. Keep the leaderboard's order inside each group.
  - [x] 2.3 Change `PodiumSlot` to take a list of players instead of one. Take the medal label and colour from the slot's `position` (1 = Gold, 2 = Silver, 3 = Bronze), never from `player.rank`.
  - [x] 2.4 In `PodiumSlot`, render up to 3 players stacked vertically, each with the name (`text-sm font-semibold text-zinc-100`, wrapping, not truncated) and that player's own `{wins}W – {losses}L` line (`text-xs text-zinc-400`). Use a flex column with a small `gap` between players.
  - [x] 2.5 When a group has more than 3 players, render a `+N more` line after the third (`text-xs text-zinc-500`), where N is the number of players not shown.
  - [x] 2.6 Keep the name area bottom-aligned and the step heights (`h-20` / `h-14` / `h-10`) unchanged, so the three steps stay level when one column has more names. Remove the fixed `min-h-[3rem]` only if it stops the column from growing.
  - [x] 2.7 An empty group renders an empty step, as today.
  - [x] 2.8 Update both callers to pass the full leaderboard: `components/stats/EventsTab.tsx:73` and `app/admin/tournament/page.tsx:89` (`<Podium players={data.leaderboard} />`).
  - [x] 2.9 In `components/events/LeaderboardTable.tsx`, show `T{rank}` when `player.tied` is true and `{rank}` otherwise, and widen the place column from `w-6` to `w-8`.
  - [x] 2.10 Create `components/events/Podium.test.tsx` (jsdom) with these cases:
    - a three-way tie for 2nd: Gold shows Joel; Silver shows Paul, Stone and Travis; Bronze shows Almir;
    - five players tied for Silver: Silver shows three names and `+2 more`;
    - everyone tied for Gold: the Silver and Bronze steps render blank (no names, no medal label), as empty steps do today (PRD requirement 9).
  - [x] 2.11 Create `components/events/LeaderboardTable.test.tsx` (jsdom): a three-way tie for 2nd renders `1`, `T2`, `T2`, `T2`, `3`.
  - [x] 2.12 Run `npx tsc --noEmit` and fix any type errors left by the `top3` → `players` rename.

- [x] 3.0 Club-day helper: midnight in America/New_York as a UTC instant (PRD 4.4, requirement 15)
  - [x] 3.1 Create `lib/time/club-day.ts` exporting `CLUB_TIME_ZONE = "America/New_York"`.
  - [x] 3.2 Add `startOfClubDay(now: Date): Date`. Use `Intl.DateTimeFormat("en-US", { timeZone: CLUB_TIME_ZONE, ... })` with `formatToParts` to read the club's local year, month and day for `now`, then find the UTC instant of that day's local midnight. Work out the UTC offset at that midnight (not at `now`), so a day on which the clocks change still returns the correct midnight. Do not add a date library.
  - [x] 3.3 Add a short doc comment explaining why: servers run in UTC, and New York evening games fall after midnight UTC.
  - [x] 3.4 Create `lib/time/club-day.test.ts` with these cases:
    - `2026-10-11T21:00:00-04:00` (9 pm New York) → `2026-10-11T04:00:00Z`;
    - `2026-10-12T01:00:00Z` (still 9 pm on Oct 11 in New York) → `2026-10-11T04:00:00Z`;
    - exactly midnight New York (`2026-10-11T04:00:00Z`) → itself;
    - clocks go forward, `2026-03-08T12:00:00-04:00` → `2026-03-08T05:00:00Z`;
    - clocks go back, `2026-11-01T12:00:00-05:00` → `2026-11-01T04:00:00Z`;
    - winter time, `2026-12-15T23:30:00-05:00` → `2026-12-15T05:00:00Z`.
  - [x] 3.5 Run `npx jest lib/time/club-day.test.ts` and make sure all cases pass.

- [x] 4.0 Event tag carries over for the rest of the day (PRD 4.4, requirements 13–14 and 16–21)
  - [x] 4.1 In `app/api/tags/route.ts`, look up the signed-in user's player (`prisma.player.findFirst({ where: { userId, deletedAt: null } })`). If there is none, `todayTag` is `null`.
  - [x] 4.2 Query the single most recent match (`orderBy: { createdAt: "desc" }`, `take: 1`) where `enteredByUserId` is the user, `voidedAt` is null, `createdAt >= startOfClubDay(new Date())`, and `participants: { some: { playerId: myPlayer.id } }`. Select only `tag`.
  - [x] 4.3 Return `{ tags, todayTag }`, where `todayTag` is that match's tag, or `null` when there is no match or its tag is empty. Leave the existing `tags` list unchanged.
  - [x] 4.4 In `app/(tabs)/enter/page.tsx`, add `todayTag` state (`string | null`, initially `null`) and set it in `fetchTags()` from the response.
  - [x] 4.5 Change `defaultTag`: in admin mode it stays `""`; otherwise it is `todayTag` when not empty, else the standard `MM/DD · Name`. Add `todayTag` to the `useMemo` dependencies.
  - [x] 4.6 Fix the prefill effect (around line 82) so that, while `tagTouched` is false, the field always shows the current `defaultTag`, including when `defaultTag` changes after the field was already filled. Today it only fills an empty field, so a `todayTag` arriving after the standard default would be ignored.
  - [x] 4.7 In `handleSubmit`'s success branch, when not in admin mode, call `setTodayTag(...)` immediately with the submitted tag sanitized the same way as `app/api/matches/route.ts:226` (trim, collapse runs of whitespace to one space; empty becomes `null`). Keep the existing `fetchTags()` call after it.
  - [x] 4.8 Check that "Enter another match" (which resets `tag` to `""` and `tagTouched` to false) now shows the carried-over tag, and that the "select all on first focus" behaviour (`tag === defaultTag`) still works with it.
  - [x] 4.9 In `app/(tabs)/enter/page.test.tsx`, update the `/api/tags` mock to return `{ tags: [], todayTag: null }` by default and add these cases:
    - with `todayTag: "fall classic"`, the tag field shows `fall classic` after load;
    - `todayTag` arriving after the standard default was filled still replaces it (make the `/api/tags` mock resolve after the session is ready);
    - after submitting a match with tag `Fall  Classic ` and pressing "Enter another match", the field shows `Fall Classic`;
    - after submitting a match with the tag cleared, the next match shows the standard default;
    - in admin mode, the tag field starts empty even when `todayTag` is set.
  - [x] 4.10 Run `npx jest "app/(tabs)/enter/page.test.tsx"` and make sure all cases pass.

- [x] 5.0 Recent-player chips ordered by recency, with an admin-mode list (PRD 4.5, requirements 22–29)
  - [x] 5.1 Create `lib/recent-players.ts` with a `RecentPlayer` type (`id`, `displayName`, `rating`, `claimed`, `matchCount`) and a pure function `orderRecentPlayers(matches, myPlayerId, limit = 10)`. Each input match carries its participants (`playerId`, `team`, `id`, and the player fields above).
  - [x] 5.2 Implement the ordering: walk the matches in the order given (the caller sorts them newest first), and for each match add players not yet in the list, skipping `myPlayerId`; stop at `limit`.
    - If the user played in the match: partner first, then the two opponents.
    - If not (an admin-entered match): Team 1, then Team 2.
    - Within one team, order by participant `id` so the result is stable.
  - [x] 5.3 Create `lib/recent-players.test.ts` with these cases:
    - an opponent from today's match comes before a partner from three weeks ago;
    - within one match, the partner comes before the opponents;
    - a player who appears in several matches is listed once, at their most recent position;
    - the list stops at 10;
    - the user's own player never appears;
    - a match the user didn't play in contributes Team 1, then Team 2.
  - [x] 5.4 Rewrite `app/api/players/recent/route.ts`:
    - Query matches directly with `prisma.match.findMany`, `voidedAt: null`, `orderBy: [{ matchDate: "desc" }, { createdAt: "desc" }]`, `take: 30`, including participants with the same player fields as today.
    - For `players`, filter on matches the user played in (`participants: { some: { playerId: myPlayer.id } }`).
    - Only when `session.user.role === "admin"`, run a second query for `adminPlayers` with `OR: [{ participants: { some: { playerId: myPlayer.id } } }, { enteredByUserId: session.user.id }]`.
    - Pass both results through `orderRecentPlayers`.
  - [x] 5.5 Return `{ players }` for regular users and `{ players, adminPlayers }` for admins. Remove `partners` / `opponents`. If the user has no player profile, return `{ players: [] }` (plus `adminPlayers: []` for admins).
  - [x] 5.6 Update the route's header comment to describe the new response.
  - [x] 5.7 In `app/(tabs)/enter/page.tsx`, replace the `recentPartners` / `recentOpponents` state with `recentPlayers` and `recentAdminPlayers`, set from the new response in `fetchRecentPlayers()`.
  - [x] 5.8 Replace the `recentAll` merge with `const recentAll = adminMode ? recentAdminPlayers : recentPlayers;`. Leave `availableChips`, `showChips`, `chipTarget` and `assignChip` unchanged.
  - [x] 5.9 In `app/(tabs)/enter/page.test.tsx`, change the `/api/players/recent` mock from `{ partners: recent, opponents: [] }` to `{ players: recent, adminPlayers: recent }`, then add:
    - chips render in the exact order the API returns them;
    - in admin mode, the strip shows `adminPlayers` (use a different list from `players` to prove it).
  - [x] 5.10 Run `npx jest lib/recent-players.test.ts "app/(tabs)/enter/page.test.tsx"` and make sure the existing chip-order tests still pass alongside the new ones.

- [x] 6.0 Verify and commit: type check, tests, build, change review, manual check in `npm run dev`
  - [x] 6.1 Run `npx tsc --noEmit` and fix any errors.
  - [x] 6.2 Run `npm run lint`. Fix new issues only; the two existing `react/no-unescaped-entities` errors in `components/enter/PlayerSelector.tsx` are known.
  - [x] 6.3 Run `npx jest`. All new tests pass and the failure count matches the baseline from 0.3.
  - [x] 6.4 Run `npm run build` and make sure it passes.
  - [x] 6.5 Run the `review-my-changes` skill and resolve anything it flags. (Flagged: the 2026-10-11 event was not a tie after head-to-head. Resolved by the user: keep head-to-head, option C.)
  - [x] 6.6 Manual check in `npm run dev` (view only), Stats → Events, on the 2026-10-11 event: it is unchanged, because head-to-head separates the 4W-2L players: podium Joel, PaulD, Stone; table `1, 2, 3, 4 …` with no `T`. Open Admin → Tournament for the same tag and check it matches. The tie display itself is covered by the component tests until a real event has a tie head-to-head cannot break.
  - [ ] 6.7 ~~Manual match entry~~ **Do NOT run. Never enter test matches: the only database is production.** The tag carry-over and chip order after a submit are covered by the automated tests in 4.9 and 5.9. The user confirms the real behaviour at the next real session.
  - [x] 6.8 Manual check on the Match screen, **view only, without submitting anything**: in normal mode the first chips are the players from your most recent real match; in admin mode the tag starts empty and the chips include players from matches you entered for others.
  - [x] 6.9 Commit to `feature/dev` with a message describing the three fixes, then push when the user approves.
