# Vector design

How every Vector screen looks. Vector is dark, uses one typeface (Geist) and one action colour (emerald). Every screen follows the rules below. A new style, or a change to one here, is a proposal: mock it up for the owner first, and change this file once it is adopted.

**Status:** adopted on 2026-12-27, and being built. Screens move over as the building-block tickets land, so until then some still show the old style. The tokens named here arrive with the first of those tickets. They live in one place, [app/globals.css](../app/globals.css), so a revision is a one-place change.

## The rules in short

- **Dark everywhere.** The one exception is Enter Match, which has its own light and dark colours, switched with its sun/moon button. That is the owner's decision, from real users' feedback, so don't propose light mode for the rest of the app.
- **Emerald means "do this" and "won".** A screen has at most one green button of its own, plus the round Match button in the tab bar.
- **Readable in the sun.** Words are never smaller than 13px, and labels never smaller than 12px. Words are zinc-400 or brighter. In sunlight, zinc-500 drops to 2.9:1 against the background and zinc-600 to 2.2:1, while zinc-400 keeps 4.3:1.
- **Never colour alone.** A win also says W, and a notice also has an icon and words.
- **Big enough to tap.** Everything you can tap is at least 44px in both directions.

## Colour

Each colour has one job. They are Tailwind's own colours, so the tokens are named for the job.

| Job | Colour | Token |
|---|---|---|
| Background | zinc-950 | `bg-background` |
| Card | zinc-900, with a hairline edge (white at 6%) | `bg-card` |
| Raised: inputs, secondary buttons, chips | zinc-800 | `bg-raised` |
| Pressed, dividers | zinc-700 | `bg-pressed`, `border-line` |
| Text | zinc-50 | `text-ink` |
| Secondary text | zinc-300 | `text-sub` |
| Dates, counts, captions, labels | zinc-400 | `text-meta` |
| Disabled controls only, never for words | zinc-600 | `text-disabled` |
| Main action fill, with zinc-950 words on it | emerald-500 | `bg-action`, `text-action-ink` |
| Green words and links | emerald-400 | `text-action-text` |
| Green behind something on a card | emerald-500 at 14% | `bg-action/14` |
| Win | emerald-400 | `text-win` |
| Loss | rose-400 | `text-loss` |
| Warning | amber-400 | `text-warn` |
| Delete, leave, void, with white words on it | rose-600 | `bg-danger` |
| Podium: Gold, Silver, Bronze | amber-400, zinc-300, amber-600 | `text-gold`, `text-silver`, `text-bronze` |

zinc-500 and zinc-600 are no longer used for words.

## Type

Geist, in eight styles. Each style has one size and one weight.

| Style | Size / line | Weight | Used for | Token |
|---|---|---|---|---|
| Title | 26 / 32, −1% tracking | bold | the page title | `text-title` |
| Headline | 18 / 24 | semibold | a sheet's or a section's title | `text-headline` |
| Body | 16 / 24 | regular | sentences | `text-body` |
| Small | 14 / 20 | regular | list rows, secondary lines | `text-small` |
| Caption | 13 / 18 | regular | dates, counts, notes: **the smallest words** | `text-caption` |
| Label | 12 / 16, caps, +8% tracking | semibold | section labels only | `text-label` |
| Big number | 56, −2% tracking | bold | a Rating at the top of a screen | `text-big` |
| Number | 20 | bold | Win Rate, scores, Ratings in a list | `text-number` |

- Numbers use even-width digits (`tabular-nums`), so columns of Ratings and scores line up.
- All capitals are for section labels only (and for the wordmark).
- Inputs stay 16px on phones, so iOS doesn't zoom in (the rule in globals.css).

## Corners and spacing

Four corner sizes, each with one job:

| Corner | For | Token |
|---|---|---|
| 12px | buttons, fields, pickers | `rounded-control` |
| 16px | cards and notices | `rounded-card` |
| 24px | the top corners of a sheet | `rounded-sheet` |
| full | chips, avatars, icon buttons, the Match button | `rounded-full` |

- Pages have 20px at each side and 24px between sections.
- Cards have 16px inside.
- A row in a list is at least 52px tall.

## Buttons

There are five kinds. A button is 48px tall, with 12px corners and 16px semibold words.

| Kind | Look | When |
|---|---|---|
| Main | emerald-500, zinc-950 words | the thing to do next; one per screen |
| Secondary | zinc-800, zinc-50 words | any other choice beside it |
| Quiet | no fill, emerald-400 words, 44px | a link-like action in a list or sheet ("See all") |
| Destructive | rose-600, white words | leave, void or delete, on its confirm sheet only |
| Small | 36px tall, 14px words, 10px corners | inside a row or card (Approve, Decline); the tap area stays 44px |

- **Icon button:** round, 40px, zinc-800 with a 20px zinc-200 icon, and a name for screen readers.
- **Pressed:** emerald-600, the main button's fill a shade darker.
- **Disabled:** a zinc-800 fill with zinc-600 words.
- **Placement:** full width at the bottom of a form or sheet, and inline everywhere else.

## Cards, lists and sheets

- **Card.** It is zinc-900, with a hairline edge (an inset 1px line of white at 6%), 16px corners and 16px inside. There is one kind of card.
- **List.** A list sits inside a card. Its rows are at least 52px tall and separated by hairline dividers. A row that opens something ends in a chevron.
- **Match row.** Used wherever a Player's Matches are listed. Tapping it opens the Match's own page. From left to right it has:
  - a round 34px W or L (emerald or rose at 14%, with 14px bold emerald-400 or rose-400 letters);
  - the score "with" the partner (15px medium), and below it "vs" the opponents and the date in Caption, cut short with "…";
  - the Rating change (15px semibold, win or loss colour) and a chevron.
  - A third line marks a Match that needs the Player:
    - "Edit · until midnight" on a Match they recorded today, with Edit as an emerald-400 link;
    - a Disputed status tag while a Dispute on it is open. A row has one mark at most: Disputed, when both apply.
- **Menu.** A short list that drops from what opened it. It is zinc-900, with 16px corners, a hairline edge and a shadow, and its rows are 48px tall. The screen below the header dims to black at 45%.
- **Sheet.** A sheet slides up from the bottom:
  - it is zinc-900 with 24px top corners and a zinc-700 grab handle;
  - its title is left-aligned, in the Headline style;
  - it has a round 32px close button;
  - the screen behind it dims to black at 55%.

## Fields and controls

- **Field.** A field is 48px tall, with its label above it (14px medium, zinc-300) and never inside it. It is zinc-900 with a 1px zinc-700 edge.
  - **Typing:** a 2px emerald-500 ring.
  - **A problem:** a 2px rose-400 ring, with the reason in words below it (13px, rose-400).
- **Search.** A field with a search icon at its start.
- **Chips** pick Players. Each is a 36px pill, zinc-800 with zinc-200 words.
  - **Picked:** emerald-500 at 14%, with emerald-400 words, a 1px emerald-500 edge and a check.
- **Segmented control.** This is how a page shows tabs inside itself, such as the Stats tabs.
  - The track is zinc-900, with 3px inside and 13px corners.
  - Each segment is 36px tall, with 10px corners and 14px semibold words.
  - The chosen segment is zinc-700 with zinc-50 words. The others have zinc-400 words.
- **Picker** (choose one of many): it looks like a field, with a chevron at its end.
- **Switch** (on or off): 48 × 28. It is emerald-500 when on and zinc-700 when off, with a white knob.

## Messages, empty screens and loading

- **Notices.** A notice has an icon, a title (15px semibold) and words (14px, zinc-300), with 16px corners.
  - **Information:** a zinc-900 notice.
  - **Done:** emerald at 12%, with an emerald-400 icon.
  - **Warning:** amber at 12%, with an amber-400 icon.
  - **Error:** rose at 12%, with a rose-400 icon.
  - **Actions:** a notice can end with up to two actions in a row: a Small button, then a quiet action (14px semibold, zinc-300 or emerald-400).
  - **Close:** a notice with nothing to do has a round 32px close button at its top right instead. There is no "OK" button.
- **Status tag.** A 22px pill beside words, for a state: 13px semibold words, 8px at each side.
  - **Good:** emerald-500 at 14%, with emerald-400 words ("Above Club average").
  - **Warning:** amber at 14%, with amber-400 words ("Disputed").
  - **Plain:** zinc-800, with zinc-300 words ("Near Club average", "Below Club average").
- **Empty screen.** It shows a card with:
  - a round 52px icon;
  - a Headline saying what will appear here;
  - a line of words (14px, zinc-400);
  - the one action that makes it appear.
- **Toast.** For small confirmations ("Link copied"): a 40px zinc-100 pill with zinc-900 words and a check.
- **Loading.** zinc-800 shapes stand in for the rows while a list loads.

## The wordmark

The name is written one way everywhere: an emerald-500 dot, then **VECTOR** in bold capitals with +12% tracking. The dot is half the height of the letters. The word is zinc-50, or zinc-300 in the header, where it sits above the Club.

The wordmark is used in all of these places:
- the header;
- the top bar of Start, Sign in, Welcome, Join and Invite;
- Demo;
- the shared Matchup page;
- the shared Podium page;
- both share pictures.

## The header

The header is 64px tall:

- **Centre.** The wordmark (12px) is on its own row, above the Club switcher (18px semibold zinc-50, with a zinc-400 chevron). Both are centred on the screen. The centre keeps 60px from each edge, and a long Club name is cut short with "…".
- **The Club switcher.** Tapping the Club opens a menu under it:
  - the menu is 280px wide and centred;
  - it lists the Player's Clubs, with the open one in semibold and an emerald-400 check;
  - "Start another Club" comes last, in emerald-400 with a plus;
  - tapping it turns the menu into a Club name field, with Cancel and Start as Small buttons.
- **Left.** The Admin gear (a 22px zinc-400 icon, 40px to tap) is shown to Admins only. Anyone else sees nothing there.
- **Right.** Profile is a round 36px zinc-800 button with the Player's initials (13px semibold, zinc-200).
- **Feedback** is in Profile, not in the header.
- **No Club yet** (Set up your Player, and a New Player's Home before their first Match): the centre holds the wordmark alone.
- **A closed Club:** an Information notice sits just under the header, with no title: "<Club> is closed. Its history stays, but nothing new can be recorded."
- **A page opened from a tab,** such as a Match's page, has a top bar instead of the header. It is 56px tall, with Back on the left (a 24px zinc-300 chevron, 44px to tap) and the page's title centred in the Headline style. The tab bar stays, with the same tab open.

## Signed-out pages

Start, Sign in, Welcome, Join and Invite are mostly seen before signing in, so they have no Club header and no tab bar. They share one layout, signed in or not:

- **Top bar.** It is 56px tall, with the wordmark (13px) centred. A Back button sits on the left where there's a step to go back to: a 24px zinc-300 chevron, 44px to tap. There is no gear, Club or Profile.
- **Title first.** The page starts with its title (the Title style), then a line in Body, zinc-300.
- **Fields** follow the field rules: the label above, any help below in Caption.
- **Messages** are notices, never coloured words on their own.
- **The other way in** goes at the bottom: a zinc-400 question with a quiet action after it, such as "New here? Start tracking" or "Already have an Account? Sign in".

## Home

Home shows what needs the Player, then their Rating, then their Matches. With a Rating, it fills about one phone screen.

- **What needs them** comes first, as notices:
  - a Dispute on a Match they recorded: a Warning notice with Accept (a Small button) and "See the Match";
  - a settled Dispute: a Done notice, shown once, with a close button;
  - the Club merge notice, with a close button;
  - for a Guest Admin, the email ask, with "Add your email" and "Not now".
- **Their Rating** is one card:
  - "Your Rating" (15px semibold, zinc-300) with its ⓘ on the left, and a status tag for the Club average on the right;
  - the Big number;
  - the change over the last 10 Matches: the number (15px semibold, win or loss colour), then "last 10 Matches" (14px, zinc-400);
  - the Trajectory across the foot of the card, edge to edge.
- **Key Drivers** is one card with three columns, for Win Rate, Form and Stability. Each column has the name in Caption, the value in the Number style, and its change below (13px medium, win or loss colour). One ⓘ beside the section's title explains all three.
- **Recent Matches** shows the 5 newest Match rows in a list, newest first, with "See all" as a quiet action.
  - A Match with a mark whose date is older than those 5, such as one they recorded today for Dec 3, goes at the top of the list until its mark ends.
  - "See all" opens **Your Matches**, a page inside the Home tab, so Home stays lit in the tab bar. It has the top bar of a page opened from a tab, then every Match by month, newest first: each month's name as a Label above a list of Match rows. "Show more" (a quiet action) ends the page. Back returns to Home.
- **ⓘ.** Home has two: one for the Rating and one for Key Drivers. Each opens a sheet of a few short sentences.
- **A New Player, before their first Match:**
  - the header with no Club yet;
  - "Welcome," and their Nickname, a line of words, and the main button "Record your first Match";
  - "What you'll get": a list of three milestones;
  - "Played here before?" as a row at the bottom.
  - **Milestone icon:** each milestone has a round 40px icon on zinc-800 (a 22px zinc-300 icon). The first is emerald-500 at 14%, with an emerald-400 icon.
- **A New Player, after a Match**, sees these in order:
  - the main button "Record a Match";
  - their progress to a Rating: "N of 5 Matches", a bar, and "N more Matches to your Rating.";
  - their Matches;
  - their last Event, with "See it". It has no ⓘ.

## A Match's page

Tapping a Match row anywhere opens the Match's own page, in the tab where it was tapped. From the top:

- the top bar of a page opened from a tab, titled "Match";
- the Event's name in the Headline style, with the date below it in Caption. A Match of more than one Game adds the number of Games, as in "Dec 12 · 3 Games";
- while a Dispute is open, a Warning notice: who disputes the score, the score they say is right, their note, and that the Match counts as recorded until the Dispute is settled. For the Match's Recorder, it ends with "Accept" and that score, as a Small button;
- the **scoreboard**, a card with a row for each Team:
  - the round W or L;
  - the two Players' Nicknames, each followed by its Rating change (13px medium, win or loss colour). The winners' names are semibold zinc-50, the others zinc-300;
  - the Team's points: 28px bold, zinc-50 for the winners and zinc-400 for the other Team;
  - in a Match of more than one Game, a column for each Game in place of that one number. Above the columns, "Game" and the Game numbers in Label. Each Game's points are 22px: bold zinc-50 for that Game's winner, medium zinc-400 for the other Team;
- "Recorded by", the Recorder's Nickname and when, in Caption;
- "See the Matchup", a row with the two Teams below it in Caption. It opens Stats › Matchup with the four Players picked;
- at the bottom, the one thing the Player can do on it, if there is one: a Caption line, then a secondary button.
  - On a Match someone else recorded for them, up to 7 days after its date and if it hasn't been disputed: "Wrong score? You can dispute it until" and the last day, then "Dispute the score".
  - On a Match they recorded today: "You can edit it until midnight. After that, ask an Admin.", then "Edit the score".

## The tab bar

The tab bar is 68px tall: zinc-950, with a zinc-800 line along its top.

- **Home and Stats.** Each has a 24px icon over its name (12px semibold, in sentence case). The open tab is emerald-400 and the other is zinc-400. The icons stay outline, because Tabler has no filled Stats icon.
- **Match**, in the middle, is a raised round button:
  - 56px, emerald-500, with a zinc-950 plus (28px, 2.25 line);
  - ringed by 6px of the background;
  - labelled "Match" below it (12px semibold, zinc-300);
  - named "Record a Match" for screen readers.

## Icons

Vector's icons are about 20 [Tabler](https://tabler.io/icons) outline icons, drawn on a 24px grid with a 1.75 line. They are copied into one Vector icons file, together with Tabler's MIT licence notice. There is no icon package.

- **The icons:** home, circle-plus, plus, chart-bar, user, settings, message, info-circle, share-2, chevron-down, chevron-right, x, check, alert-triangle, search, trophy, calendar, users, copy, flag, bolt.
- **Sizes:** 24px in the tab bar, 20px in rows and buttons, and 16–18px beside words.
- **Badges** keep their own drawings, in their own file.

## Enter Match

Enter Match keeps its own two sets of colours, the `--em-*` variables in globals.css: dark by default, and light from the sun/moon button. Every other rule here still applies to it.

## What changed on 2026-12-27

These styles are new or changed from before:

- **Main buttons:** white or zinc-100 before; emerald-500 with dark words now.
- **Faint words:** zinc-500 and zinc-600 before; zinc-400 or brighter now.
- **Small words:** 9–12px in places before; 13px for words and 12px for labels now.
- **The name:** written five ways before; one wordmark now.
- **Header:**
  - before: "Vector" on the left, the Club in the middle, and the gear, Feedback and Profile icons on the right;
  - now: the wordmark above the Club, both centred, the gear on the left for Admins, and Profile initials on the right. Feedback moves into Profile.
- **Tab bar:** grey capitals before; icons, sentence-case names and an emerald open tab now, with a raised round Match button.
- **Stats tabs:** underlined tabs before; a segmented control now.
- **Corners:** mixed sizes before; 12, 16, 24 or full now, by job.
- **Sheets:** 24px corners, a left-aligned title and a round close button.
- **Cards:** one card, zinc-900 with a hairline edge.
- **Icons:** paths copied in from Feather and one-off drawings before, with no licence notice; Tabler now, in one file with its notice.

## What changed on 2026-12-28

- **Signed-out pages:** each had its own look before, such as Invite's mono type and Sign in's green and red words; now they share one layout: a top bar with the wordmark, the title first, labels above fields and notices for messages.
- **Header with no Club yet:** the wordmark alone in the centre.
- **Home:**
  - before: a filter, Recent Performance dots, a win-probability line, up to 20 Matches, three cards that open and close (Disputes, Recorded for you, Today's Matches) and five ⓘ;
  - now: what needs the Player as notices, one Rating card, one Key Drivers card, 5 Recent Matches with "See all", marks on Match rows, and two ⓘ.
  - "See all" opens Your Matches, a page inside the Home tab.
  - Tapping a Match opens its own page. The hidden long-press is gone.
  - A marked Match goes at the top of Recent Matches until its mark ends, even when its date is older.
- **A Match's page:**
  - before: the Club header, a card for each Team, a Scores card, and no way to the Matchup or to dispute;
  - now: a top bar with Back, the scoreboard, "See the Matchup", and the one thing the Player can do on it.
- **A New Player's Home:** numbered circles before; milestone icons now. After a Match, there's no filter, dots or win-probability line.
- **Notices:** an "OK" button and outline buttons before; a close button, or up to two actions inside the notice, now.
- **Closed Club:** a grey line before; an Information notice under the header now.
- **Club switcher:** the same menu as before, in the new look, with the screen dimmed behind it.
- **New:** the status tag, the Match row with its marks, the menu, the milestone icon, the top bar of a page opened from a tab, and the scoreboard, with a column for each Game when a Match has more than one.
