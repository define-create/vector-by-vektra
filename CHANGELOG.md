# Changelog

All notable changes to Vector by Vektra are recorded here.
Versions follow [Semantic Versioning](https://semver.org/): MAJOR for breaking changes, MINOR for new features, PATCH for fixes.

## [Unreleased]

Work for the next update happens on `feature/dev` and is listed here until it ships.

### Changed
- Matches are now saved through one endpoint that can record several Matches at once, ready for the faster ways of entering a round. Recording a Match on Enter Match works as before, but a Match now records a single Game, so "+ add game" is gone from Enter Match (editing an existing Match with several Games still works). If anything in a group of Matches is refused, none of them is saved. The hourly limit on recording still counts each Match, so a group that goes past it is refused whole, saying how many you can still record ([#32](https://github.com/define-create/vector-by-vektra/issues/32)).
- A new Enter Match screen asks one question at a time: who your partner was, who you played, then each Team's score, tapped from large buttons (11, 15, 21, then 0–14, and "Other" for anything else), so the phone keyboard never opens. Names come from your recent Players, with "Search or add" for anyone else; a new Player is added only after you confirm. The finished Match shows the winning Team in green with WON and the losing Team outlined in red with LOST; level scores can't be submitted. After saving you see the result, the Event and how many Matches it has today, then "Record another" or "Done". The Event is chosen at the top and kept on your phone for the rest of the day. Admins choose "Recording for Me" or "Others", also kept for the day. The screen is high-contrast, dark by default, with a sun/moon button for light, which your phone remembers. The pencil-and-camera button opens typing for now ([#33](https://github.com/define-create/vector-by-vektra/issues/33)).
- Enter Match has a second layout, Tray: the Match card stays at the top with each Team's names and a score box, and a panel at the bottom shows the name buttons, then the score pad, which moves to the other Team by itself. Tap a score box to enter or change that Team's score. The Steps/Tray button in the top line switches layouts at any time without losing anything already filled in, and your phone remembers the choice; Steps is the default ([#34](https://github.com/define-create/vector-by-vektra/issues/34)).
- An Event typed with different capitals or extra spaces now joins the Event that already exists, under its existing name, wherever you record or edit a Match. One occasion no longer splits into two Leaderboards. On the Admin Tags page, renaming a Tag onto another Event ignores capitals and spaces too, merges the two, and refreshes Leaderboards and home screens. The rename form is now above the list of Tags, and "Rename" on a Tag takes you to it ([#36](https://github.com/define-create/vector-by-vektra/issues/36)).
- A new Event sheet opens from the top of Enter Match. Search every Event, or create one ahead of time; a name that already exists, ignoring capitals and spaces, is offered instead of created again. Below the search are the current Event with its Matches today, the last 7 days' Events (when, how many Matches, and who made them), your automatic Event ("MM/DD · your name"), and No Event, which stays set for the day. Each new day starts with the automatic Event. An Event you create is used for the rest of that day, and you can delete it if it has no Matches. It no longer carries over from the last Match you recorded on another device that day ([#37](https://github.com/define-create/vector-by-vektra/issues/37)).
- An Event now has a Roster: the Players expected or present. They come first when you choose names on Enter Match, followed by your recent Players. Everyone recorded in a Match joins the Event's Roster automatically, marked ●. Open the Roster from the link beside the names on Enter Match, or from the Event sheet, to remove someone, add several Players at once, or add a new name after confirming it. After creating an Event you can copy the Roster of a recent one. Every Recorder at the Event shares the same Roster, and changing it never changes a Match. Merging two Events on the Admin Tags page, or two Players, merges their Rosters too ([#38](https://github.com/define-create/vector-by-vektra/issues/38)).
- Recorded some Matches under the wrong Event? Or forgot to choose one? When you switch Events, to or from No Event included, Enter Match now offers to move the Matches you recorded today too. Only their Event changes: scores and Ratings stay the same, and their Players join the new Event's Roster. Matches recorded by anyone else stay where they are ([#39](https://github.com/define-create/vector-by-vektra/issues/39)).
- Admins can now make someone a Scorekeeper, who can record Matches they didn't play in. Those Matches count straight away. On Enter Match a Scorekeeper gets the same "Recording for Me" or "Others" choice as Admins. They aren't flagged for recording many Matches, and the limit of 20 saves an hour no longer applies to them. A new Scorekeepers page in Admin gives and removes the permission, and shows how many Matches each Scorekeeper recorded in the last 30 days. Both changes work at once and appear in the Audit Log. The Admin list of Matches now calls whoever recorded a Match its Recorder, and searching for an account in Admin also finds names and handles, not only emails ([#40](https://github.com/define-create/vector-by-vektra/issues/40)).
- Type a whole round at once. The pencil button on Enter Match still reads a Match typed as "me & Blake beat Casey & Drew 11-7", and now takes several: one per line, or one after the other. Each becomes a card. You check the cards and submit them together: either all of them are saved or none. A first name is enough when only one Player on the Event's Roster or among your recent Players has it; a name that fits several is amber with "?", and each problem shows on its card with a way to fix it. A name that only Players elsewhere in the Club have is amber too, never linked by chance: each of them is offered with when they last played and their Event, beside New Player, and choosing one fills in that name on the other cards as well. You can drop a card and undo that, add a Match, confirm a new Player once for the whole round, and change the Event for all the Matches at once. Leaving with Matches not submitted asks first. After "lost to", the winning Team now always gets the higher score, whichever order it's typed in. A "#tag" in the text no longer sets the Event ([#41](https://github.com/define-create/vector-by-vektra/issues/41)).
- When you check a typed round, a Match that looks already recorded now says so on its card before you submit: who recorded it, when, and under which Event. Choose Keep to record it anyway, or Drop. Two Matches in the round that are the same are flagged too. It checks again when you change a Match or the Event ([#42](https://github.com/define-create/vector-by-vektra/issues/42)).
- The home screen now has "Recorded for you": your Matches from the last 7 days that someone else recorded, with the result, who recorded each one, when, and under which Event. A badge counts the ones added since you last opened it. After 7 days a Match leaves the list and stays in your history ([#46](https://github.com/define-create/vector-by-vektra/issues/46)).
- You can now dispute a Match you played in that was recorded wrongly. Tap Dispute beside it in "Recorded for you" within 7 days, change the copy into the right result (a score, a Player, or who played with whom), add a note if it helps, and send it. The Match keeps counting and Ratings don't change until the Dispute is settled. Until then everyone who played in it sees it marked Disputed, and tapping the mark shows the result that was proposed. A Match you recorded yourself can't be disputed: fix it on the day, or ask an Admin. Admins get an email for each Dispute ([#47](https://github.com/define-create/vector-by-vektra/issues/47)).
- Admins settle Disputes on a new Open Disputes page in Admin, which the Dispute email now links to. Each one shows the Match as recorded, who recorded it, the result the Player says is right and their note. Accept it, adjust it first, or reject it. Accepting replaces the Match with the right result under the same Event and date, and Ratings are recalculated. Voiding or editing a disputed Match on the Matches page settles its Dispute too ([#48](https://github.com/define-create/vector-by-vektra/issues/48)).
- The home screen shows a Disputes card when there's something in it. If a Match you recorded is disputed, you can accept the proposed result there until midnight (New York time) on the day you recorded it; after that an Admin settles it. Disputes you raised are listed too, and for 7 days after one is settled you see whether it was accepted, adjusted or rejected, and the Match's result ([#49](https://github.com/define-create/vector-by-vektra/issues/49)).
- Admins now get a reminder email about a Dispute nobody has settled: once a day for 3 days, starting after its first day open. Each reminder lists the waiting Disputes, with the result as recorded and the result proposed, and links to Open Disputes; the third is marked final. If nobody settles it by the next night, the Dispute expires and the Match stays as recorded. The Disputes card shows it as Expired, and that Match can't be disputed again ([#52](https://github.com/define-create/vector-by-vektra/issues/52)).
- The Disputes card on the home screen now opens and closes like "Recorded for you": closed, it shows how many Disputes are on it and how many are new since you last opened it, leaving out what you did yourself. Clear hides everything on it, on every device you use, until a Dispute is raised or settled ([#52](https://github.com/define-create/vector-by-vektra/issues/52)).
- Sign in without a password: type your email, then the 6-digit code Vector emails you, in the same window. Your phone can offer the code from the email in one tap, and pasting it fills all six boxes. A code works once, for 15 minutes, and five wrong tries end it; ask for a new one at any time. Signing in with a code also verifies your email. "Use a password instead" signs in as before, and "Forgot password?" is there ([#54](https://github.com/define-create/vector-by-vektra/issues/54)).
- The sign-in email now has a link too. On the phone or computer that gets the email, tap it and press Sign in. Opening the link alone uses nothing, so a work email's link checker can't use it up before you do. The link and the code are one: using either ends both, and both stop working after 15 minutes ([#55](https://github.com/define-create/vector-by-vektra/issues/55)).
- Create an Account with just your email and a code: no password, and no verification email to wait for. Your email is verified as you sign in, and Vector asks your name once. To use a password later, set one with "Forgot password?". Create account now works the same way, and a never-verified email is verified with a code on the setup screen ([#56](https://github.com/define-create/vector-by-vektra/issues/56)).
- Admins have a new Join link page with the Club's join link, Copy and Share buttons, and its QR code, to bring newcomers in at the court. Replace link makes the old link and QR code stop working at once; opening an old one says to ask a member for the current link. Someone already signed in joins with one tap; an Account with no Player is first asked to find its name. The sign-in screen tells newcomers to ask a member for the Club's link or QR code ([#59](https://github.com/define-create/vector-by-vektra/issues/59)).
- Newcomers join as a Guest: open the Club's link or scan its QR code, type your name, and you're in, with no email. A Guest sees the Club's Leaderboards, Events, Podiums and recent Matches, and records Matches they play in. The phone keeps the Guest signed in, even after a long time away, and scanning the code again signs it back in rather than making a second Guest. Clearing the browser, or signing out, loses the Guest, though its Player and Matches stay and an Admin can reconnect them; Profile warns before signing out. A Guest can't be made a Scorekeeper or send Invites, and Vector never emails a Guest. Signing in with an email on that phone ends its Guest ([#60](https://github.com/define-create/vector-by-vektra/issues/60)).
- Joining with a name a Member of the Club already has now asks "Is this you?" first. If that Member has an Account, it offers "Sign in with your email"; if they're Unclaimed, it says to ask a member or Admin for your Invite; if they're a Guest, it says to ask an Admin to reconnect you. "I'm a different <name>" joins as a new Player. Capitals and extra spaces don't matter, and typing a name never hands over anyone's Matches ([#61](https://github.com/define-create/vector-by-vektra/issues/61)).
- A Guest can record up to 3 Matches a day in each Club, counted from midnight in the Club's time zone. A group of Matches that would go over is refused whole, saying how many the Guest can still record today and that adding an email lets them keep going. The hourly limit still applies too, and Accounts with an email aren't limited this way ([#62](https://github.com/define-create/vector-by-vektra/issues/62)).
- Admins have a new Merge review requests page for merges that need a second look. Each request shows why, and both Players with their Accounts and newest Matches. Approve merges the second Player into the first, still refusing two Players who played in the same Match; Decline puts a Player claimed with an Invite, or one whose Guest has moved to an Account, back to Unclaimed, and the Account keeps its own Player. Each request is decided once, and both appear in the Audit Log. Adding an email to a Guest and opening an Invite make them ([#64](https://github.com/define-create/vector-by-vektra/issues/64)).
- A Guest can now add an email with a 6-digit code, from a sheet over the screen they're on, which stays as it was. Enter Match offers it once after a Guest's first Match is saved, and on the Guest limit's message. If no Account has that email, the Guest becomes an ordinary Account and keeps everything. If the email already has an Account, the phone signs in to it and the Guest is retired: an Account with no Player takes the Guest's Player, and the Guest's recorded Matches get the Account as their Recorder ([#63](https://github.com/define-create/vector-by-vektra/issues/63)).
- When a Guest adds the email of an Account that has its own Player, a Player the Guest made is merged into the Account's, and the Account's email is told: "Not you? Tell us." (It's told too when an Account with no Player takes a Guest's Player that has Matches.) Two Players who played in the same Match aren't merged: an Admin decides on Merge review requests. So does a Player the Guest claimed with an Invite, when the Account's Player has Matches of its own. Meanwhile the phone uses the Account ([#65](https://github.com/define-create/vector-by-vektra/issues/65)).
- Opening an Invite when you already have a Player no longer says to contact an Admin: "Add <name>'s Matches to your history" merges that Player into yours. If the two played in the same Match, an Admin decides instead, the screen says so, and the Invite stays unused. You can't claim with an Invite you made yourself ([#68](https://github.com/define-create/vector-by-vektra/issues/68)).
- Hand someone their Invite at the court: the Invite sheet now shows the Invite's QR code as it opens, with Copy link and, where the phone offers it, Share. Sending it by email stays optional, and reopening the sheet shows the same Invite. More people can now send an Invite for an Unclaimed Player: whoever played with them, as before, and also whoever recorded a Match they're in, and Admins and Scorekeepers. Guests still can't, and no longer see an Invite button. Claiming with an Invite makes the Player a Member of the Club. The Invite email no longer says the sender played with you ([#66](https://github.com/define-create/vector-by-vektra/issues/66)).
- Opening an Invite when you're not signed in now gets you in with one tap: "This is me — see my history" makes you a Guest who has already claimed that Player, under its name and in its Club, with no email or password, and Home shows your history straight away. Whoever sent the Invite still gets the "joined" email. A phone that already has a Guest signs it back in first, and is offered to add the Invite's Matches to it. An unknown, used or expired Invite says so and says to ask for a new one, and an older Invite stops working once its Player has been claimed. Opening your own Invite this way doesn't hand you the Player: adding your email to that Guest is refused ([#67](https://github.com/define-create/vector-by-vektra/issues/67)).
- After saving a Match with someone new, the Saved screen offers "Give <name> their Invite" for each new Unclaimed Player. It shows their Invite's QR code straight away, so they can claim their Player before they leave the court. It's offered to whoever recorded the Match, whether they played or not, but not to Guests ([#69](https://github.com/define-create/vector-by-vektra/issues/69)).
- Claiming a Player now always needs an Invite or an Admin. The setup screen no longer lets an Account with a verified email search for a name and tap "This is me": it says to ask someone you played with, or an Admin, for your Invite, and the Home link now reads "Already played here? Get your history". An email proves you own an inbox, not that you're that Player ([#70](https://github.com/define-create/vector-by-vektra/issues/70)).
- Everything recorded so far now belongs to the Founders Club, whose name shows at the top of the app. Nothing else changes: every Player is a Member, and Admins and Scorekeepers keep their roles in it. New Players join it when they're first recorded. This prepares for more than one Club ([#58](https://github.com/define-create/vector-by-vektra/issues/58)).
- Home is never empty for a new Player. Until you have 5 Matches, it shows a "Record your first Match" button, the Leaderboard of the Club's latest Event and the Club's 5 most recent Matches, all real, above the example dashboard, whose cards are now each labelled "Example". An Account with no Player sees the same Home instead of being sent to set one up, with a link to find their name if they've played here ([#71](https://github.com/define-create/vector-by-vektra/issues/71)).
- Match Stats on the Stats screen now shows a new Player example numbers, labelled "Example", instead of an empty chart, until they have 5 Matches. An Account with no Player sees them too ([#72](https://github.com/define-create/vector-by-vektra/issues/72)).

### Fixed
- Merging two Players on the Admin Players page is now refused when they played in the same Match, with a message saying so. It used to go ahead and put one Player in that Match twice. Merging into a Player who was already merged away is refused too, and of two Merges of the same Player at once, only one goes through ([#57](https://github.com/define-create/vector-by-vektra/issues/57)).
- When a Match is corrected and someone is no longer in it, their Rating now goes back straight away. It used to stay wrong until the nightly recalculation, or for good if it was their only Match ([#48](https://github.com/define-create/vector-by-vektra/issues/48)).
- The "Forgot password?" link, the link in the password reset email and the page for requesting a new verification email now open when you're signed out. They used to send you back to sign-in, so a forgotten password couldn't be reset.
- Shared matchup links show their preview image again in messages and social posts.
- Matchup Projection no longer stays on "Computing projection…" when you clear a Player before the answer arrives. Changing the time range in Match Statistics, or a search on the Admin Players page, no longer lets a late answer replace the one you asked for ([#50](https://github.com/define-create/vector-by-vektra/issues/50)).

## [1.3.0] - 2026-12-17

### Changed
- Saving a Match is faster: it no longer waits for Ratings to be recalculated, which now happens just after. The confirmation says Ratings will update in a moment ([#29](https://github.com/define-create/vector-by-vektra/issues/29)).
- The duplicate warning now also appears when you recorded the same Match yourself, and it says who recorded the earlier Match, when, and under which Event. "The same day" now means the club's day in New York time, so an evening Match is no longer compared with the next morning's. A Match is also flagged if it was already recorded under the same Event in the last 7 days ([#30](https://github.com/define-create/vector-by-vektra/issues/30)).
- You can now fix your own Match until midnight (New York time) on the day you recorded it, instead of only for 20 minutes. The home screen now lists every Match you recorded today, not just the last one, each with a link to fix it and a countdown to midnight. After that, a fix needs an Admin. The edit screen no longer shows the "Game Scores" heading twice ([#31](https://github.com/define-create/vector-by-vektra/issues/31)).

## [1.2.0] - 2026-12-17

No visible change for players. The test site can now be filled with an anonymised copy of the real data ([#16](https://github.com/define-create/vector-by-vektra/issues/16)).

### Added
- A Refresh dev step that copies the live data into the test database with every name, email, password, Tag and note replaced, and checks the copy before using it ([#25](https://github.com/define-create/vector-by-vektra/issues/25)).

### Changed
- The release step no longer shows a failed database change's full error, which could quote data, in its public log ([#25](https://github.com/define-create/vector-by-vektra/issues/25)).

## [1.1.0] - 2026-12-16

No visible change for players. This update prepares safer releases and a separate test site ([#16](https://github.com/define-create/vector-by-vektra/issues/16)).

### Added
- A nightly encrypted backup of all the app's data, checked by restoring it each time and kept for 90 days ([#23](https://github.com/define-create/vector-by-vektra/issues/23)).
- Automatic checks on every change: lint, tests, a build, and a check that the database's structure matches the code ([#18](https://github.com/define-create/vector-by-vektra/issues/18), [#22](https://github.com/define-create/vector-by-vektra/issues/22)).
- Database changes are now applied only by a release step that backs up first ([#24](https://github.com/define-create/vector-by-vektra/issues/24)).
- Outside production, every page says "Test site, not real results", search engines are kept out, and emails go only to the owner, marked as a test ([#19](https://github.com/define-create/vector-by-vektra/issues/19), [#20](https://github.com/define-create/vector-by-vektra/issues/20)).

### Changed
- Request limits are counted separately for the live site and test sites. Current counts start again from zero once ([#19](https://github.com/define-create/vector-by-vektra/issues/19)).

## [1.0.2] - 2026-12-16

### Fixed
- Enter Match no longer picks a player for you when the name you typed is only part of theirs (typing "Al" no longer selects "Alice"). It still fills in a player automatically when exactly one has the name you typed, ignoring case and extra spaces; otherwise it asks whether you mean an existing player. ([#17](https://github.com/define-create/vector-by-vektra/issues/17))

## [1.0.1] - 2026-12-05

### Changed
- On-screen wording now matches the project glossary: "unclaimed player" instead of "shadow profile", "projection" instead of "prediction" (including shared links and the opt-out setting), and the admin "Tournament" screen is now "Events". ([#1](https://github.com/define-create/vector-by-vektra/issues/1))

## [1.0.0] - 2026-12-05

First production release. `main` is the production branch, deployed by Vercel.

### Match entry
- Enter Match screen with player selection, per-game scores, and a Submit button that appears once players and scores are filled in.
- Free-text mode for recording a result in one line.
- Recent-player chips, ordered by who you played with most recently (partner first), filling player slots in order.
- Event tags, with a default tag (`MM/DD · name`); a tag you enter carries over for the rest of the club day (New York time).
- Duplicate-match detection (warn, cancel or proceed) and match-entry abuse prevention with rate limiting.
- Banner for new players until they have entered 5 matches.

### Ratings and stats
- Rating engine with nightly batch recompute and incremental recompute after each match.
- New players (fewer than 10 matches) no longer drag down a partner's rating.
- Rating chart synced with rating history for any selected date.
- Matchups screen: head-to-head projection with confidence, volatility, momentum and expectation gap; low-confidence projections are labelled.
- Stats → Events tab with a podium and leaderboard per event; tied players share a podium step and show as T2, T3… in the table (head-to-head breaks ties first).

### Accounts and players
- Sign-up with email verification, password reset, and claiming an existing shadow profile (with its match history).
- Invite a player to claim their profile; share a matchup prediction.
- Projections opt-out.
- In-app feedback.

### Admin
- Tournament screen and event podiums for any tag.
- Edit and void matches.
- Link verified accounts to existing shadow profiles; merge players.

### App
- Three-tab navigation with a top bar, screen transitions, and fixes for mobile browser toolbars hiding on scroll.
- Faster screen loading and caching of event data.

[Unreleased]: https://github.com/define-create/vector-by-vektra/compare/v1.3.0...HEAD
[1.3.0]: https://github.com/define-create/vector-by-vektra/compare/v1.2.0...v1.3.0
[1.2.0]: https://github.com/define-create/vector-by-vektra/compare/v1.1.0...v1.2.0
[1.1.0]: https://github.com/define-create/vector-by-vektra/compare/v1.0.2...v1.1.0
[1.0.2]: https://github.com/define-create/vector-by-vektra/compare/v1.0.1...v1.0.2
[1.0.1]: https://github.com/define-create/vector-by-vektra/compare/v1.0.0...v1.0.1
[1.0.0]: https://github.com/define-create/vector-by-vektra/releases/tag/v1.0.0
