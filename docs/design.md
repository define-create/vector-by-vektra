# Vector design

How every Vector screen looks. Vector is dark, uses one typeface (Geist) and one action colour (emerald). Every screen follows the rules below. A new style, or a change to one here, is a proposal: mock it up for the owner first, and change this file once it is adopted.

**Status:** adopted on 2026-12-27, and being built. Screens move over as the building-block tickets land, so until then some still show the old style. The tokens named here live in one place, [app/globals.css](../app/globals.css), so a revision is a one-place change. The icons are in [components/VectorIcons.tsx](../components/VectorIcons.tsx).

## The rules in short

- **Dark everywhere.** The one exception is Enter Match, which has its own light and dark colours, switched with its sun/moon button. That is the owner's decision, from real users' feedback, so don't propose light mode for the rest of the app.
- **Emerald means "do this" and "won".** A screen has at most one green button of its own, plus the round Match button in the tab bar.
- **Readable in the sun.** Words are never smaller than 13px, and labels never smaller than 12px. Words are zinc-400 or brighter. In sunlight, zinc-500 drops to 2.9:1 against the background and zinc-600 to 2.2:1, while zinc-400 keeps 4.3:1.
  - A check in the tests keeps this rule. It reads every screen and component and fails on `text-xs`, a 9–12px size (as a class, an inline font size or the wordmark's size), or zinc-500 or zinc-600 words or placeholders, naming each file and line. zinc-600 may stay on a disabled control (`disabled:text-zinc-600`). It also catches the disabled colour on words that aren't disabled, and zinc-500 or zinc-600 written in an SVG or a style. Its short list of exceptions gives each one's reason, such as the 12px muted wordmark above the Club in the header. The two share pictures are outside it, because the image generator draws them 1200px wide with their own sizes.
- **Never colour alone.** A win also says W, and a notice also has an icon and words.
- **Big enough to tap.** Everything you can tap is at least 44px in both directions.
- **Names stand alone.** A Player's name is never shown with initials beside it: "Kit Moss", not "KM Kit Moss". The one place initials appear is the Profile button in the header, which has no name beside it.

## Colour

Each colour has one job. They are Tailwind's own colours, so the tokens are named for the job.

| Job | Colour | Token |
|---|---|---|
| Background | zinc-950 | `bg-background` |
| Card | zinc-900, with a hairline edge (white at 6%) | `bg-card` |
| Raised: inputs, secondary buttons, chips | zinc-800 | `bg-raised` |
| Pressed, and a field's edge | zinc-700 | `bg-pressed`, `border-line` |
| Hairline: a card's edge, and the dividers in a list | white at 6% | `border-hairline`, `divide-hairline` |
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
| Big number | 56 / 59, −2% tracking | bold | a Rating at the top of a screen | `text-big` |
| Number | 20 / 28 | bold | Win Rate, scores, Ratings in a list | `text-number` |

- One class gives the whole style: its size, line height, weight and tracking.
- Numbers use even-width digits (`tabular-nums`), so columns of Ratings and scores line up. `text-big` and `text-number` have them already.
- All capitals are for section labels only (and for the wordmark). `text-label` writes in capitals by itself.
- Inputs stay 16px on phones, so iOS doesn't zoom in (the rule in globals.css).

## Corners and spacing

Four corner sizes, each with one job:

| Corner | For | Token |
|---|---|---|
| 12px | buttons, fields, pickers | `rounded-control` |
| 16px | cards and notices | `rounded-card` |
| 24px | the top corners of a sheet | `rounded-t-sheet` |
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
| Quiet | no fill, emerald-400 words, 44px | a link-like action in a list or sheet ("See all"). Beside a green one, a second quiet action can have zinc-300 words ("Use a different email") |
| Destructive | rose-600, white words | leave, void or delete, on its confirm sheet only |
| Small | 36px tall, 14px words, 10px corners | inside a row or card (Approve, Decline); the tap area stays 44px |

- **Icon button:** round, 40px, zinc-800 with a 20px zinc-200 icon, and a name for screen readers.
- **A main button with an icon:** a 20px icon before the words, 8px from them, as a New Player's "Record your first Match" starts with plus.
- **Pressed:** emerald-600, the main button's fill a shade darker.
- **Disabled:** a zinc-800 fill with zinc-600 words.
- **Placement:** full width at the bottom of a form or sheet, and inline everywhere else.

Each kind is one piece, in [components/Button.tsx](../components/Button.tsx): a button, a link that looks like a button, and the icon button. A screen gives it only its spacing, never its own colours or size.

## Cards, lists and sheets

- **Card.** It is zinc-900, with a hairline edge (an inset 1px line of white at 6%), 16px corners and 16px inside. There is one kind of card, and the `card` class gives all of it. `bg-card` is its colour alone.
- **List.** A list sits inside a card. Its rows are at least 52px tall and separated by hairline dividers. A row that opens something ends in a chevron.
  - **Choose one:** where one row is picked, the whole row is the choice, and it ends in a round 22px mark: a 1px zinc-700 ring, or, once chosen, a 2px emerald-500 ring around a 10px emerald-500 dot. Screen readers hear a radio group.
- **Match row.** Used wherever a Player's Matches are listed. Tapping it opens the Match's own page. From left to right it has:
  - a round 34px W or L (emerald or rose at 14%, with 14px bold emerald-400 or rose-400 letters);
  - the score "with" the partner (15px medium), and below it "vs" the opponents and the date in Caption, cut short with "…";
  - the Rating change (15px semibold, win or loss colour) and a chevron.
  - A third line marks a Match that needs the Player:
    - "Edit · until midnight" (13px, zinc-400) on a Match they recorded today, with Edit as a semibold emerald-400 link to the Edit screen. Tapping Edit opens the Edit screen; tapping anywhere else on the row opens the Match's page. The mark goes at midnight;
    - a Disputed status tag while a Dispute on it is open. A row has one mark at most: Disputed, when both apply.
- **Menu.** A short list that drops from what opened it. It is zinc-900, with 16px corners, a hairline edge and a shadow, and its rows are 48px tall. The screen below the header dims to black at 45%.
- **Sheet.** A sheet slides up from the bottom:
  - it is zinc-900 with 24px top corners and a zinc-700 grab handle;
  - its title is left-aligned, in the Headline style;
  - it has a round 32px close button;
  - the screen behind it dims to black at 55%;
  - it takes the focus as it opens, so screen readers hear its title, and gives it back to what opened it as it closes.

Each is one piece: the `card` class, the list, its rows, and the choose-one list and its rows in [components/List.tsx](../components/List.tsx), and the sheet in [components/BottomSheet.tsx](../components/BottomSheet.tsx), with its round close button in [components/Button.tsx](../components/Button.tsx). A menu is the card with a shadow.

- **Enter Match's sheet** is the same sheet in Enter Match's colours, in [components/enter/match/Sheet.tsx](../components/enter/match/Sheet.tsx), with the same top (`SheetTop`). Where one of its own buttons already closes it (Back, Skip, Done, Keep it, Keep checking, Leave it there), it has no close button.

## Fields and controls

- **Field.** A field is 48px tall, with its label above it (14px medium, zinc-300) and never inside it. It is zinc-900 with a 1px zinc-700 edge.
  - **Typing:** a 2px emerald-500 ring.
  - **A problem:** a 2px rose-400 ring, with the reason in words below it (13px, rose-400).
- **Search.** A field with a search icon at its start.
- **Chips** pick Players, and the Badges shown beside a name. Each is a 36px pill, zinc-800 with zinc-200 words.
  - **Picked:** emerald-500 at 14%, with emerald-400 words, a 1px emerald-500 edge and a check.
- **Segmented control.** This is how a page shows tabs inside itself, such as the Stats tabs.
  - The track is zinc-900, with 3px inside and 13px corners.
  - Each segment is 36px tall, with 10px corners and 14px semibold words.
  - The chosen segment is zinc-700 with zinc-50 words. The others have zinc-400 words.
  - Screen readers hear tabs, with the chosen one marked. The arrow keys move between them, and each segment is still a 44px tap.
  - **As a choice** of how a screen works, not tabs, such as Enter Match's Recording for, it's a named group of buttons, with the chosen one pressed. Each button is reached with Tab. Its segments are as wide as their words, with 14px either side.
- **Picker** (choose one of many): it looks like a field, with a chevron at its end.
- **Switch** (on or off): 48 × 28. It is emerald-500 when on and zinc-700 when off, with a white knob. Every on/off setting is a switch, never a checkbox.
- **Phones.** An input's words are at least 16px on phones, so iOS doesn't zoom in. A smaller size is lifted to 16px; a larger one, such as a code's digits, stays.

Each is one piece: the field, the box for longer words, the search field and the picker in [components/Field.tsx](../components/Field.tsx), the chip in [components/Chip.tsx](../components/Chip.tsx), the switch in [components/Switch.tsx](../components/Switch.tsx), and the segmented control in [components/Segmented.tsx](../components/Segmented.tsx). Enter Match keeps its own. A code's six boxes and a Game's score boxes aren't fields, but the code's boxes take a field's colours and rings, and each box has a name for screen readers, since none has a label above it.

## Messages, empty screens and loading

- **Notices.** A notice has an icon, a title (15px semibold) and words (14px, zinc-300), with 16px corners.
  - **Information:** a zinc-900 notice.
  - **Done:** emerald at 12%, with an emerald-400 icon.
  - **Warning:** amber at 12%, with an amber-400 icon.
  - **Error:** rose at 12%, with a rose-400 icon.
  - **Actions:** a notice can end with up to two actions in a row: a Small button, then a quiet action (14px semibold, zinc-300 or emerald-400).
  - **No title:** a notice whose words say it all, such as a closed Club's, has no title.
  - **Close:** a notice with nothing to do has a round 32px close button at its top right instead. There is no "OK" button.
  - **Staying:** a notice that is the screen's own message stays, with no close button: a Match under Dispute, the words a sheet ends on once it's sent. Where the message is the whole page, it is the page's title and line instead, as on a sign-in link that no longer works, which offers "Email me a new code". Where there is nothing to do there, it is an empty screen, as on a Club's link that no longer works. It goes when its screen or its state does.
  - **Icons:** as the style board draws them: info-circle for Information, check for Done, and alert-triangle for Warning and Error. Each icon is named for screen readers ("Warning", "Error") and the title says what happened, so a notice never relies on colour alone.
  - **Screen readers** hear an Error notice at once and a Done notice politely. Any other notice is announced only when it comes in reply to something the Player did, such as "Recorded already?".
  - **Problems:** a problem with a field shows on the field. Any other problem, such as an action that failed, is an Error notice: its title says what failed ("Couldn't leave the Club") and its words say why, or what to do.
- **Status tag.** A 22px pill beside words, for a state: 13px semibold words, 8px at each side.
  - **Good:** emerald-500 at 14%, with emerald-400 words ("+23 Above Club average").
  - **Warning:** amber at 14%, with amber-400 words ("Disputed").
  - **Plain:** zinc-800, with zinc-300 words ("−12 Below Club average", "Level with Club average", "Unclaimed"). The Pro label, "Pro, free during early access", is a Plain status tag.
  - It is one piece, in [components/StatusTag.tsx](../components/StatusTag.tsx). Admin's pills share its shape in their own colours, because Admin needs red ones: emerald for Active and succeeded, amber for running, rose for Flagged and failed, and solid rose-600 with white words for "<N> flagged". A plain fact in Admin, such as Voided or an Audit action, is the Plain tag. Every Disputed mark is the Warning tag: in a Match row, in an Event's Matches and in a Head-to-Head's history.
- **Empty screen.** It shows a card with:
  - a round 52px icon;
  - a Headline saying what will appear here;
  - a line of words (14px, zinc-400);
  - the one action that makes it appear.
  - It is for a whole screen, tab or section with nothing yet. A list inside a card says in one line what will appear there instead, so there's no card inside a card.
  - A page whose whole message is that something can't be used, with nothing to do there, is an empty screen too: the alert icon, a Headline saying what's wrong, and the line saying what to do instead, with no action. A Club's link that no longer works is one.
- **Toast.** For small confirmations ("Link copied"): a 40px zinc-100 pill with zinc-900 words and a check. It sits above the tab bar and any sheet, goes away by itself after a moment, and screen readers announce it each time, inside the sheet when one is open. A button keeps its own words: Copy link stays Copy link.
- **Loading.** zinc-800 shapes stand in for the rows while a list loads: a circle and two lines a row, in a card, or one line a row for a list of names alone, such as Events. Screen readers hear what is loading. Something that isn't a list, such as a chart, a QR code or a Projection, gets one shape its size.

Each is one piece: the notice in [components/Notice.tsx](../components/Notice.tsx), the empty screen in [components/EmptyScreen.tsx](../components/EmptyScreen.tsx), the toast in [components/Toast.tsx](../components/Toast.tsx), and the loading rows and shape in [components/LoadingRows.tsx](../components/LoadingRows.tsx).

## The wordmark

The name is written one way everywhere: an emerald-500 dot, then **VECTOR** in bold capitals with +12% tracking. The dot is half the height of the letters. The word is zinc-50, or zinc-300 in the header, where it sits above the Club.

The wordmark is used in all of these places:
- the header;
- the top bar of Start, Sign in, Welcome, Join and Invite;
- Demo;
- the shared Matchup page;
- the shared Podium page;
- both share pictures.

It is one piece, in [components/Wordmark.tsx](../components/Wordmark.tsx), sized by its letters: 13px in a top bar and alone in the header before there's a Club, 12px above the Club in the header, and 28px in the share pictures. The word is written "Vector" and shown in capitals by its style, so screen readers say the name rather than spell it.

## The header

The header is 64px tall, with no line under it. Its frame is one piece, [components/nav/HeaderBar.tsx](../components/nav/HeaderBar.tsx), shared by the app and the Demo:

- **Centre.** The wordmark (12px) is on its own row, above the Club switcher (18px semibold zinc-50, with a zinc-400 chevron). Both are centred on the screen. The centre keeps 60px from each edge, and a long Club name is cut short with "…".
- **The Club switcher.** Tapping the Club opens a menu under it:
  - the menu is 280px wide and centred;
  - it lists the Player's Clubs, with the open one in semibold and an emerald-400 check;
  - "Start another Club" comes last, in emerald-400 with a plus;
  - tapping it turns the menu into a Club name field, with Cancel and Start as Small buttons.
- **Left.** The Admin gear (a 22px zinc-400 icon, 40px to tap) is shown to Admins only. Anyone else sees nothing there.
- **Right.** Profile is a round 36px zinc-800 button with the Player's initials (13px semibold, zinc-200). It is the one place initials appear.
- **Feedback** is in Profile, not in the header.
- **No Club yet** (Set up your Player, and a New Player's Home before their first Match): the centre holds the wordmark alone, at 13px.
- **With no name to use,** Profile shows the user icon in place of initials. The initials are the first letters of the first two words of the Player's Nickname: RC for Riley Chen, R for Riley.
- **The Demo** has the same header: the wordmark above the invented Club's name, and the Demo tag on the right, with no gear and no Profile. The Demo tag is a 28px pill, amber-400 at 12%, with "Demo" in the Label style in amber-400. It is the only Demo tag on the screen.
- **The Demo strip** sits under the Demo's header, 12px from each side: 44px tall, amber-400 at 12%, with 12px corners. It says "**Demo** · nothing here is saved" (14px zinc-200, "Demo" in amber-400 semibold) and ends with a quiet Small "Start tracking", which opens Start. Under it come the Demo's screens and the app's tab bar: Home, and Stats with its own Stats tabs (Match Stats, Matchup and Events).
- **The Demo's Match** opens a sheet, "Record a Match", since the Demo saves nothing. It says, in Body zinc-300: "In your own Club, this is where a Match goes in: pick the four Players, type the score, done. The Demo saves nothing, so it stops here." Under it come the main button "Start tracking your games", which opens Start, and a quiet "Keep looking around" in zinc-300, which closes the sheet, as its round close button does. The page under it stays as it was.
- **A closed Club:** an Information notice sits just under the header, with no title: "<Club> is closed. Its history stays, but nothing new can be recorded."
- **A page opened from a tab,** such as a Match's page, has a top bar instead of the header. It is 56px tall, with Back on the left (a 24px zinc-300 chevron, 44px to tap) and the page's title centred in the Headline style. The tab bar stays, with the same tab open; from anywhere else, such as a link, Home is lit. Back returns to where the page was opened in the app, or to the lit tab's first screen for a page opened from outside it, such as a shared link, so Back never leaves Vector. The top bar is one piece with the signed-out pages', [components/TopBar.tsx](../components/TopBar.tsx), with the title in place of the wordmark; the page around it is [components/nav/TabPage.tsx](../components/nav/TabPage.tsx).
- **The test-site strip.** Outside production, every page starts with a 28px amber-400 strip saying "Test site, not real results", in 13px semibold zinc-950. Full-screen layouts leave room for it.

## Signed-out pages

Start, Sign in, Welcome, Join and Invite are mostly seen before signing in, so they have no Club header and no tab bar. They share one layout, signed in or not:

- **Top bar.** It is 56px tall, with the wordmark (13px) centred. A Back button sits on the left where there's a step to go back to: a 24px zinc-300 chevron, 44px to tap. There is no gear, Club or Profile.
- **Title first.** The page starts with its title (the Title style), then a line in Body, zinc-300. A line in Caption zinc-400 may come just above the title, such as who sent an Invite. A page that is only a message with nothing to do, such as a Club's link that no longer works, is an empty screen instead, with no title above it.
- **Fields** follow the field rules: the label above, any help below in Caption.
- **Messages** are notices, never coloured words on their own.
- **The other way in** goes at the bottom: a zinc-400 question with a quiet action after it, such as "New here? Start tracking" or "Already have an Account? Sign in".
- **Played here before?** A signed-in Player joining a Club with Unclaimed Players is asked first. Under the title and its line come the search field, then the choose-one rows, each with the Nickname (16px semibold) and "<N> Matches · last played <date>" in Caption zinc-400. Then the main button, the secondary button, and a centred note in Caption zinc-400. Before anything is typed, the list shows only the likely ones; a search that finds no one says so in one line (14px, zinc-400).
- **Invite.** "<Inviter> invited you · <N> Matches together" above the title (the "together" part only when there is at least one), then "Is this you?", or "Is <Nickname> also you?" for a Player signed in with their own. Then:
  - **the Player card:** the Nickname (20px bold) with a Plain status tag, "Unclaimed"; the Rating in the Big number style, with "Rating" beside it (14px zinc-400); "<N> Matches · <W>% Win Rate" (15px zinc-300); and, under a hairline, "Last 7" in Caption with a 26px W or L for each, oldest first;
  - **Recent Matches:** the Label, then a list of the Player's 3 latest Matches, newest first. Each row has a 26px W or L, the score "with" the partner (15px medium, "with" in zinc-400), and "vs" the opponents and the date in Caption;
  - the main button, "Yes, this is me" (or "Yes, add my Matches", with "Their Matches join <their own Nickname>'s." above it in Body), then "No email needed. You can add one later." in Caption signed out, or the secondary button "Not me" signed in;
  - "Already have an Account? Sign in" at the bottom, signed out.
  - Opened by whoever made it: "You invited <Player>", the title "Send this to <Player>", the card and the Matches, and nothing to press.
  - An Invite that has been used, has expired or doesn't work is an empty screen saying so, with who to ask for a new one, and "Already have an Account? Sign in" at the bottom for someone not signed in.
- **W or L, small.** On Invite, a Match's result is a round 26px W or L: emerald-500 or rose-400 at 14%, with 13px bold emerald-400 or rose-400 letters. Screen readers hear "Win" or "Loss".
- **Start's ways in.** Start ends with a card of two list rows, Sign in and See the Demo. Each row has a 20px zinc-400 icon, its name (15px semibold) and a line in Caption zinc-400, and ends in a chevron. Under the card come how to join a Club, then the maker's line, "Vector is made by Vektra · vektrahq.com", both in Caption zinc-400, with vektrahq.com in emerald-400. Start fits one phone screen.

## Set up your Player

An Account with no Player yet sees this, with the header with no Club yet and the tab bar.

- The title "Set up your Player", then its line in Body zinc-300.
- **Two plain cards**, each with its title in the Headline style and a line in 14px zinc-300 under it:
  - **"Played here before?"** says to ask for an Invite and open it on this phone.
  - **"New here?"** says "Start as a new Player.", then has the Nickname field with its help line and the main button "Create my Player".
- **The "or" divider** sits between them: "or" in Caption zinc-400, centred between two 1px zinc-800 lines.
- **Similar names.** When the typed Nickname looks like the names of Unclaimed Players, the second card lists them in a Warning notice, each name with its Matches in Caption, and says to ask for an Invite instead. "None of these are me — start as a new Player" is its quiet action, and brings back the main button.

## Home

Home shows what needs the Player, then their Rating, then their Matches. With a Rating, it fills about one phone screen.

- **What needs them** comes first, as notices:
  - a Dispute on a Match they recorded, while they can still accept it (until midnight on the day they recorded it): a Warning notice, "<Nickname> disputes a score", with the score they say is right, then Accept and that score (a Small button) and "See the Match" (a quiet action in zinc-300). Accepting stays on Home and says so in a Done notice;
  - a settled Dispute, to the Player who disputed and the Recorder unless they settled it: a Done notice, "<Nickname>'s Dispute is settled" ("Your Dispute is settled" to the Player who disputed), saying how it ended, shown once, with a close button;
  - the Club merge notice, with a close button;
  - for a Guest Admin, the email ask, with "Add your email" and "Not now";
  - after joining a Club and asking its Admins to add the Matches recorded for them, "You're in <Club>": a Done notice with a close button.
- **Their Rating** is one card:
  - "Your Rating" (15px semibold, zinc-300) with its ⓘ on the left, and a status tag on the right saying how far the Rating is above or below the Club average ("+23 Above Club average", "−12 Below Club average", or "Level with Club average" when it rounds to 0), Good when above and Plain otherwise;
  - the Big number;
  - the change over the last 10 Matches: the number (15px semibold, win or loss colour), then "last 10 Matches" (14px, zinc-400);
  - the Trajectory across the foot of the card, as wide as the words above it: the Rating over the last 15 Matches as a 2px zinc-500 line with a dot on each Match, win or loss colour, 8px, and the newest 12px; 76px tall, with no fill and no first or last Rating. Before a second Match, the card has no change and no Trajectory.
- **Key Drivers** is one card with three columns, for Win Rate, Form and Stability. Each column has the name in Caption, the value in the Number style, and its change below (13px medium, win or loss colour). One ⓘ beside the section's title explains all three.
- **Recent Matches** shows the 5 newest Match rows in a list, newest first, with "See all" as a quiet action.
  - A Match with a mark whose date is older than those 5, such as one they recorded today for Dec 3, goes at the top of the list until its mark ends.
  - "See all" opens **Your Matches**, a page inside the Home tab, so Home stays lit in the tab bar. It has the top bar of a page opened from a tab, then every Match by month, newest first: each month's name as a Label above a list of Match rows. "Show more" (a quiet action) ends the page while there are older Matches, and adds the next 30. Back returns to Home; Back from a Match opened here returns to the same place in Your Matches.
- **ⓘ.** Home has two: one for the Rating and one for Key Drivers. Each opens a sheet of a few short sentences.
- **A New Player, before their first Match:**
  - the header with no Club yet;
  - "Welcome," and their Nickname in the Title style, then "Record a Match you just played. Vector does the rest." in Body zinc-300, and the main button "Record your first Match", starting with the plus icon;
  - "What you'll get" (the Label), then a list of three milestones in a card, each with its milestone icon, its title (16px semibold) and a line (14px, zinc-300): plus for "Your first Match", chart-bar for "5 Matches" and trophy for "A day of play";
  - for an Account with no Player yet, "Played here before?" as a row at the bottom, as Start's ways in are drawn: the user icon, "Get the Matches already recorded for you" in Caption, and a chevron. It opens Set up.
  - **Milestone icon:** each milestone has a round 40px icon on zinc-800 (a 22px zinc-300 icon). The first is emerald-500 at 14%, with an emerald-400 icon.
- **A New Player, after a Match**, sees these in order:
  - the main button "Record a Match", starting with the plus icon;
  - their progress to a Rating, in a card: "Your Rating" (16px semibold) and "N of 5 Matches" (14px, zinc-400), an 8px bar, and "N more Matches to your Rating." (14px, zinc-300);
  - Recent Matches, as for everyone;
  - their last Event: the Label "Your last Event" with "See it" (a quiet Small action), which opens Stats › Events; then "<Event> · <date> · you played N Matches" in Caption, and its Leaderboard in a card. It has no ⓘ.

## A Match's page

Tapping a Match row anywhere opens the Match's own page, in the tab where it was tapped. The people who can open it, and who see an open Dispute on it, are as before: its Players, its Recorder and the Club's members, and the Dispute for its Players, its Recorder and Admins. A Match that can't be opened is an empty screen under the same top bar: "Match not found" (it may be in a Club you're not in), or "This Match is no longer available" for a Void Match. From the top:

- the top bar of a page opened from a tab, titled "Match";
- the Event's name in the Headline style, with the date below it in Caption. A Match of more than one Game adds the number of Games, as in "Dec 12 · 3 Games". A Match with no Event has its date as the headline, with "3 Games" under it when it has more than one Game;
- while a Dispute is open, a Warning notice: who disputes the score, the score they say is right, their note, and that the Match counts as recorded until the Dispute is settled. For the Match's Recorder, it ends with "Accept" and that score, as a Small button;
  - its title is "<Nickname> disputes the score", or "You dispute the score" for the Player who disputes it;
  - the score they say is right is in the scoreboard's order, as in "They say Riley & Jo 7–11 Lee & Kit, not 11–7." The recorded score follows "not" only when the Players stay where they were; a Dispute that changes Players just names them. Their note goes on a line of its own, in quotation marks;
  - then who settles it: "Accept by midnight, or an Admin settles it." for the Recorder on the day they recorded it, "<Recorder> can accept it by midnight, or an Admin settles it." for anyone else that day, and "An Admin settles it." after that. "Until then the Match counts as recorded." follows;
  - Accept opens the corrected Match's page, since accepting replaces this Match with it;
- the **scoreboard**, a card with a row for each Team, the winners first, with a hairline between them:
  - the round W or L, big: 34px, with 14px bold letters, in the colours of the small one;
  - the two Players' Nicknames (15px), each followed by its Rating change (13px medium, win or loss colour), with a real minus sign, as in "−10". The winners' names are semibold zinc-50, the others zinc-300. A Rating change the Ratings don't have yet is left out;
  - the Team's points: 28px bold, zinc-50 for the winners and zinc-400 for the other Team;
  - in a Match of more than one Game, a column for each Game in place of that one number, 34px wide. Above the columns, "Game" and the Game numbers in Label. Each Game's points are 22px: bold zinc-50 for that Game's winner, medium zinc-400 for the other Team;
  - the winners are the Team that won more Games; a Match whose Games are split evenly goes to the Team with more points;
- "Recorded by", the Recorder's Nickname (or "you") and when, in Caption, as in "Recorded by Jo Park today at 10:42 AM.";
- "See the Matchup", a list row in a card, with the users icon (20px zinc-400), "See the Matchup" (15px semibold) and the two Teams below it in Caption zinc-400, cut short with "…", ending in a chevron. It opens Stats › Matchup with the four Players picked. Only the Match's four Players see it, since a Matchup starts from your own Player;
- at the bottom, the one thing the Player can do on it, if there is one: a Caption line (centred, zinc-400), then a full-width secondary button, at the bottom of the screen when the page is shorter than it.
  - On a Match someone else recorded for them, up to 7 days after its date and if it hasn't been disputed: "Wrong score? You can dispute it until" and the last day, then "Dispute the score".
  - On a Match they recorded today: "You can edit it until midnight. After that, ask an Admin.", then "Edit the score".

## The tab bar

The tab bar is 68px tall: zinc-950, with a zinc-800 line along its top.

- **Home and Stats.** Each has a 24px icon over its name (13px semibold, in sentence case). The open tab is emerald-400 and the other is zinc-400. The icons stay outline, because Tabler has no filled Stats icon.
- **Match**, in the middle, is a raised round button:
  - 56px, emerald-500, with a zinc-950 plus (28px, 2.25 line);
  - ringed by 6px of the background;
  - labelled "Match" below it (13px semibold, zinc-300), in line with the other two names;
  - named "Record a Match" for screen readers.
- **Room for Match.** The button rises 26px above the bar (`--spacing-tab-rise`), so every tab screen leaves that much room at its bottom. Enter Match fills it with its own colour, so the light Enter Match still reaches the bar.
- **The open tab** is marked as the current page for screen readers; Match is, while Enter Match is open. The tab bar is drawn in [components/nav/BottomNav.tsx](../components/nav/BottomNav.tsx).

## Icons

Vector's icons are about 20 [Tabler](https://tabler.io/icons) outline icons, drawn on a 24px grid with a 1.75 line. They are copied into one Vector icons file, together with Tabler's MIT licence notice. There is no icon package.

- **The icons:** home, circle-plus, plus, chart-bar, user, settings, message, info-circle, share-2, chevron-down, chevron-right, x, check, alert-triangle, search, trophy, calendar, users, copy, flag, bolt.
- **Enter Match adds:** history, layout-bottombar, keyboard, sun, moon, map-pin, minus, circle-check, user-plus, repeat, arrows-exchange.
- **Sizes:** 24px in the tab bar, 20px in rows and buttons, and 16–18px beside words. An icon is 20px unless given a `size`.
- **Screen readers** skip an icon unless it's given a name, as in `<SettingsIcon label="Settings" />`. An icon beside words that say the same thing needs no name.
- **Badges** keep their own drawings, in their own file. Beside a name, the first two show, then "+N" in Caption zinc-400 for the rest.

## Enter Match

Enter Match keeps its own two sets of colours, the `--em-*` variables in globals.css: dark by default, and light from the sun/moon button. Every other rule here still applies to it, with one difference: its main button is 56px tall, with 16px corners and 19px bold words, a size for using at the court. Every part below has its light colours too.

**Its colours.** Besides the background, words, action, won, lost and warning colours it has already:

| Job | Dark | Light |
|---|---|---|
| The edge of a tile, row, card or court pill | zinc-400 | zinc-600 |
| The fill of a tile, row or card | zinc-900 | zinc-100 |
| A name pill on a court | zinc-800 | zinc-200 |
| The court | emerald-950 | emerald-50 |
| The kitchen | emerald-900 | emerald-100 |
| Court lines and the net | zinc-200 | zinc-950 |
| The glow around the spot being filled, and on the half that won | emerald-400 at 28% | emerald-700 at 22% |
| The chosen segment of a segmented control | zinc-700 | zinc-200 |

The edge keeps 7.7:1 against the dark background and 7.8:1 against the light one, so tiles stand out in the sun without a hard white outline.

### The layouts

There are five layouts. Anyone who can enter a Match can use any of them, and switching keeps what's filled in.

- **Steps:** one question at a time, under the summary line.
- **Tray:** the Match card on top, with the names and the score in a panel at the bottom.
- **Court:** the Match on a court seen from above.
- **Baseline:** the court as you see it standing at your baseline.
- **Courts:** an Event's courts at once. A Scorekeeper or Admin gets every court of a Round. Anyone else gets one court, with them on it.

The phone keeps each Player's pick. With no pick yet, a New Player starts on Court and everyone else on Steps. A New Player who starts on Court keeps it as their pick, so it doesn't change under them at their fifth Match. Until the screen knows whether you're a New Player, it waits to show the layout.

### The top line

One row that never wraps:

- **The Event:** a map-pin, the Event's name (15px semibold, cut short with "…") and a chevron. It takes the room the buttons leave.
- **Four round buttons**, each 40px with a 2px edge, the fill and a 20px icon. They are icons only, each named for screen readers:
  - **Today's Matches** (history). A green count sits on its corner: a 20px emerald-500 pill with 13px extrabold words and a 2px ring in the background colour. With no Matches today, there's no count. It opens the **Today** sheet: a row for each Match you recorded today, newest first. Each row is at least 60px, with 14px corners and the edge. It has the result (17px bold) and when (14px), and ends in a chevron that opens the Match's page. The newest row ends in **Undo** (16px bold emerald) instead: it makes the Match Void, takes it off the sheet and out of the count, closes the sheet, and puts the Match back on the screen as it was before Save. If Undo fails, an alert under the rows says "This Match couldn't be undone. It's still saved." and why. Under the rows, a line (15px) gives the Event and how many today, then "Open one to see it, Edit it or Dispute it."
  - **Layout** (layout-bottombar). It opens the layout picker.
  - **Type a round** (keyboard).
  - **Light or dark** (a sun in dark, a moon in light).
- **Recording for**, for a Club's Scorekeepers and Admins only, goes under the top line: "Recording for" (15px semibold) and the segmented control, Me or Others. In Enter Match the control has a 2px edge around it. Its chosen segment is zinc-700 (zinc-200 in light), and the others have Enter Match's secondary words. With Others, no spot on the court is "you".

### The parts

- **Name tile.** The names to pick from are tiles, two a row, 8px apart. Each tile is at least 52px tall, with 14px corners, the 2px edge and the fill. The name stands alone (17px semibold), cut short with "…". The last tile is **Search or add**: a dashed edge, a search icon and 16px bold emerald words.
- **The question.** Steps keeps its 28px extrabold question. The court layouts use 21px extrabold, so the court fits above it. An action such as "Roster" or "Find or add" sits at its right, as 15px bold emerald words.
- **The summary line** (Steps): "Riley & ? vs ? & ?", filled, with the 2px edge.
- **The score in one tap.** Each Team has a group: "<Team> won" (14px bold), then the scores it could have won by, 11–0 to 11–9, five a row, 6px apart. Each score is 44px tall (42px on a court), with 12px corners, the edge and the fill, in 17px bold. One tap gives both scores and the winner, so a Match can't end in a tie. Below the groups, a dashed button, "Past 11, or another score" (44px, 12px corners, 16px bold emerald words), opens the score pad, which asks each Team's points in turn. Tapping the finished Match's score brings back the score in one tap. In Tray, the groups are in the panel under "Who won? Tap the score", and the card's score boxes show – until the score is in.
- **The finished Match** (Steps and Tray). There's a block for each Team, with "vs" between them: the 2px edge, 16px corners, the fill and 12px inside. The names are 22px bold. The score is an 84px-wide button in the won or lost colour, with 40px extrabold words. "Tap a name or the score to change it" goes below (15px).
- **The result line** (the court layouts): "Riley & Jo beat Lee & Sam 11–7", 22px extrabold and centred, with the score in emerald. "Tap a name or the score to change it" goes below it.
- **Save Match** is the main button, at the bottom. A typed round says "Save 3 Matches". Enter Match never says "Submit".

### The court

- **Court**, from above. Their half is beyond the net and yours is nearest you. The court has 2px court lines and 16px corners. Each service box is 80px tall and each kitchen 38px, and the net is a dashed band between the kitchens. Once all four names are in, the service boxes are 48px, through the finished Match, so the score in one tap fits under the court.
  - **A Player** is their name (19px extrabold, cut short with "…"). The Recorder has "you" (13px semibold) under their name.
  - **An empty spot** is a 40px dashed pill with a plus and "Partner", "Opponent" or "Player", inside a 44px tap target.
  - **The spot being filled** has a solid emerald-400 edge and a 5px glow around it. After each pick, the next empty spot glows. Tapping an empty spot makes it the one being filled. The question below the court asks for that spot, as in "Who did you play?", with no hint line: the court shows which spot it is.
  - **Tapping a name** clears its spot, which then glows. Each name is a tap target at least 44px each way. A score already in leaves the court, with its W and L and the result line, until the fourth name is back.
  - **Screen readers** hear each Player's name, and each empty spot's role with "empty" or "being filled", as in "Partner, being filled". The score box says both Teams' points.
  - **After the score,** each kitchen shows its Team's W or L (26px), the winners' half glows, and the losing Team's names fade to half. The score sits on the net in a 70 × 82 box, with a 2px court-line edge and 14px corners, on the background. It holds each Team's points (30px extrabold, emerald for the winners), theirs above the line and yours below, split by a 2px line. Tapping the box changes the score. Level scores from the score pad say "Scores can't be level. Tap the score to change it." in place of the result line.
  - **After a save,** the empty court waits, as Tray's card does, until the next Match starts. Then it shows you in your spot and the other three spots empty.
- **Baseline.** The court in perspective, as you see it from your baseline, with the net standing up, on the fill with 16px corners. It's 290px tall while names go in, 182px once all four are in, so the score in one tap fits under it, and 250px once the score is in, to fit the score box. The names nearest you are 20px extrabold, and the far ones 16px, each cut short with "…" to its half of the court. Beyond the net, an empty spot's pill is 36px with 14px words. The score hangs on the net in a box 123 × 110, with a 2px court-line edge and 14px corners, on the background. It has a row for each Team, theirs first, a 40px W or L and the points (44px extrabold, emerald for the winners), split by a 2px line. Tapping the box changes the score. Everything else works as on Court: the glowing spot, tapping a name, the screen readers' words, the losers' names fading, the result line, and the empty court waiting after a save.
- **Courts.** Each court lies across the phone: one Team on the left, the other on the right, and the net down the middle. "Court 1" goes above it in the Label style. With several courts, each is 80px tall. A Player's one court is 150px.
  - **Names** are 16px extrabold, cut short with "…", with "you" under the Recorder's as on Court. An empty spot is a 30px dashed pill with 13px words, inside a 44px tap target: "+ Player".
  - **The score.** Before the score, a dashed "Score" pill (36px, with the edge colour and 15px bold emerald words) sits in the middle of the court. The court being scored glows, and its pill has a solid emerald edge and a 5px glow. Once it's scored, the pill says "11 – 7" (18px extrabold, inside a 44px tap target), with the winners' points in emerald and the losers' grey, and each end of the court has a 22px W or L (13px extrabold). Tapping it changes the score.
  - **A Player's one court** says "+ Partner" or "+ Opponent" in its empty spots, as on Court, or "+ Player" with Recording for Others. It has no Score pill while names go in. Once all four are in, the Score pill glows in the middle, with a solid emerald edge and words in place of the dashed one, and the court glows with it; the score in one tap is under the court, as on Court. It has no − or +, no Rounds and no Sitting out. A Scorekeeper or Admin gets every court of a Round instead.
  - **How many courts:** while names go in, "Round 1" has − and + (34px round buttons, the edge and the fill) around "3 courts" (15px bold). Once every court is full they go, so the heading fits on one line; clearing a name brings them back. It starts at the number of Players ÷ 4, rounded down, and at one court with no Event or an empty Roster. The phone keeps a change for the Event.
  - **Filling the courts:** under them, "Tap a Player into the glowing spot" (14px bold), with "Find or add" at its right. Then a tile for each Player not yet on a court: 44px tall, three a row, 8px apart, with 12px corners, the edge, the fill and 15px semibold words.
  - **Scoring a court:** tapping its "Score" pill, or its score, opens a sheet, "Court 3 · who won?", with the score in one tap for that court's Teams. Its "Past 11, or another score" asks each Team's points on the score pad in the sheet, under the court layouts' question, as in "What did Riley & Jo score?". The Round's heading says "Round 1" while names go in, then "Round 1 · tap each score", then "Round 1 · all scored".
  - **Sitting out:** "Sitting out" (14px bold), then a 36px pill for each Player sitting out: the fill, a 2px edge and 15px bold words. While a spot glows, their edges turn dashed emerald. Tap one to put them in the glowing spot. In Round 1 it shows the Roster's other Players once every court is full, in place of the tiles.
  - **The next Round** has "Round 2" with "Who's playing" (15px bold emerald) at its right, which opens the Roster. Under it is the segmented control Winners up / Shuffle / Same, its segments sharing the width, then its courts, filled, and Sitting out. It has no − or +: it keeps Round 1's number of courts, and no Recording for line, which is settled in Round 1, so three courts fit. A line under Sitting out (14px, 1.4 line height, the secondary words) says "Eli and Fay play first in Round 3. Tap a name to change it.", with full names when two share a first name. The count of courts scored waits for the first score. Tapping a name clears its spot, which glows, and the heading says "Round 2 · who plays here?" with "Find or add" at its right. Then tapping a name on another court moves that Player to the glowing spot, and the line says "Lee moved to Court 1. Tap a name for Court 2's glowing spot."
  - **Save** for a Round: "Save Round 1 · 3 Matches" appears once every court is scored, under "Tap a court to change its score or its Players." (15px). Until then, once every spot is filled or a court is scored, a line in its place says "2 of 3 courts scored" (15px semibold). It saves every court's Match together. The Saved note says "Round 1 saved · 3 Matches", and its Undo takes back the whole Round and puts it back on the screen, filled in and scored. The next Round comes filled, with the same number of courts.

### After a save

There's no Saved screen. The entry screen stays, with these at the top:

- **The Saved note:** a 2px emerald-500 edge, 16px corners, a 22px circle-check, "Saved · beat Lee & Sam 11–7" (16px bold, cut short with "…") and **Undo** (16px bold emerald). When the Match has a new Player, their Invite goes below a line in the note: a user-plus, "Sam is new to Vector" and "Give Sam their Invite", with the Player's whole Nickname; when the line is too long for one row, the Invite goes under the words. After a Round, the note says "Round 1 saved · 3 Matches".
- **Next Match?** (21px extrabold), then a row for each quick pick: Same four, and Swap partners both ways. Each row is 58px tall, with 14px corners, the edge and the fill. It has the pick's name in the Label style, the two Teams (17px bold, cut short with "…"), and an emerald icon at its end (repeat, or arrows-exchange). One tap fills the four.
- **Other Players** is the main button, at the bottom. It starts a new Match with you in it.
- **Undo** that fails says why under the note, in the error box, with the Today sheet's words, and the note stays. Switching Recording for starts the next Match, so the note and Next Match? go.
- **In Tray,** Next Match? is in the panel, and the empty Match card waits until the next Match starts, so the note, the picks and the button fit the phone. **In Court and Baseline,** the empty court waits the same way. **On Courts,** a Player's one court stays above Next Match?, with you on it and nothing glowing; tapping an empty spot starts the next Match with that spot glowing. It waits as on Court where it wouldn't fit: for a Scorekeeper or Admin, who has the Recording for line, and when the Saved note gives an Invite.

A typed round, a first Match that starts a Club, a Guest's offer to add an email, and the slides after a New Player's first Match keep the Saved screen until they are reviewed.

### The layout picker

A sheet titled "Layout", with a card for each layout, two a row and 10px apart. Each card has the edge, the fill and 14px corners. It holds a small drawing of the layout on the background, its name (17px extrabold) and a line about it (13px):

- Steps: "One question at a time"
- Tray: "The Match on top, names below"
- Court: "The Match on a court, from above"
- Baseline: "The court as you see it from your baseline"
- Courts: "All your Event's courts at once"

The chosen card has an emerald-500 edge (emerald-700 in light) and a 24px check, and screen readers hear that it's chosen. Tapping a card switches to it, keeps what's filled in, and closes the sheet. Under the cards: "Vector keeps your pick on this phone." (14px).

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

## What changed on 2026-12-29

- **Sign in:**
  - before: one page, with Check your email shown under the "Sign in" title, the messages above the form as notices, and a sign-in link that no longer works as a staying notice;
  - now: Email and Check your email are each a page in the signed-out layout, with Back. Check your email shows the email it went to in zinc-50 semibold, inside its line. "Send a new code" and "Use a different email" stand one above the other, the second a quiet button in zinc-300. A wrong code rings every box in rose-400, is announced, and puts the cursor back in the first box. "Too many tries" is an error notice. A link that no longer works says so in the page's title and line.
  - Create account and Player setup keep their look.
- **Start:** a name field asking "What's your nickname (visible to others)?", and three lines of links at the bottom, before; now the top bar, a field labelled Nickname with its help line, a card that opens Sign in or the Demo, and the maker's line.
- **Welcome and Join:**
  - before: centred on the screen, with "Your nickname" or "Your name" in the field, and a Club link that no longer works as a staying error notice;
  - now: the signed-out layout, with the field labelled Nickname. Join's button names the Club, and its help line says who sees the Nickname. "Is this you?" has Back, and its Invite and Guest lines are in Caption zinc-400. Joining while signed in has the same layout, with its title and the main button. A Club link that no longer works is an empty screen with the alert icon, and "Already have an Account? Sign in" at the bottom.
  - Profile labels the name Nickname, not "Display name".
- **Names:** initials beside names in places, such as "KM Kit Moss"; the name alone now. The Profile button keeps its initials.
- **Enter Match:**
  - **Tiles:** an outline with a hard zinc-200 edge before; filled now, with a softer zinc-400 edge (zinc-600 in light).
  - **Layouts:** a pill that flipped between Steps and Tray before; a Layout button now, which opens a picker of five layouts: Steps, Tray, Court, Baseline and Courts.
  - **The top line:** the Steps/Tray pill and a "Type or photo a round" pill before; round icon buttons now, for Today's Matches with its count, Layout, Type a round, and light or dark.
  - **Recording for:** a black-and-white switch before; the segmented control now.
  - **The score:** each Team's points in turn before; one tap now, such as 11–7, with the score pad behind "Past 11, or another score".
  - **The button:** "Submit Match" before; "Save Match" now.
  - **After a save:** the Saved screen with Record another and Done before; the Saved note with Undo, the next Match in one tap, and Other Players now.
  - **New:** the court colours, the Court, Baseline and Courts layouts, the glowing spot, sitting out, and the layout picker.

## What changed on 2026-12-30

- **Joining a Club signed in:**
  - before: "Join <Club>" and one button, always;
  - now: in a Club with Unclaimed Players, "Played here before?" comes first, with a search and a list to choose one Player from. Choosing ends in Ask to add their Matches; "No, I'm new here" only joins.
  - **Home** then starts with a done notice: "You're in <Club>", and who its Admins were asked about.
  - **New:** the choose-one row.
- **Set up your Player:**
  - before: numbered circles, an amber "OR" pill, a "Your display name" field and a secondary button;
  - now: two plain cards with Headline titles, "Played here before?" and "New here?", a plain zinc "or" between them, the Nickname field with its help line, and the main button "Create my Player". Similar names still show as a Warning notice, now with Match capitalised.
  - **New:** the "or" divider.
- **Invite:**
  - before: its own mono look, a "Your invite" pill and a "Powered by Vector · vector.app" footer; the inviter with their initials, "Your pickleball stats are already here.", the buttons, a card with three stat columns and dots for the last results, and then the Matches;
  - now: the signed-out layout. "<Inviter> invited you · <N> Matches together" above "Is this you?", the Player card (the Nickname, an Unclaimed tag, the Rating as the Big number, Matches and Win Rate, and the Last 7 as W and L marks), Recent Matches, then the button. Signed in, "Not me" is a secondary button. A used or expired Invite is an empty screen.
  - **New:** the Plain status tag in use, the 26px W or L, and a Caption line above a signed-out page's title.
- **Demo:**
  - before: an amber box saying "An invented Club after six months of play", pill tabs for Home, Leaderboards, Stats and Matchup, a Club snapshot and "You're looking around as …" on Home, a second Demo tag beside Match Statistics and Matchup Projection, and a footer about joining a Club and signing in;
  - now: the app's header with the Demo tag, the Demo strip, and the app's tab bar. Home is laid out as the app's Home; Stats has the app's Stats tabs, with Leaderboards called Events. Match opens a sheet that explains recording and offers Start.
  - **Matchup's cards:** their dividers are hairlines, and their faint words (zinc-500 to zinc-700) are zinc-400, here and in the app.
  - **ⓘ:** zinc-400, brighter than its zinc-500 before, everywhere in the app.
  - **New:** the Demo strip, and the Demo tag's new look.
- **Readable words in Profile, Badges, invites and the shared parts:**
  - the tab bar's names and the small W or L letters: 12px before, 13px now;
  - "+N" for more Badges beside a name: a 9px count on the last Badge's corner before, "+N" after the Badges in Caption zinc-400 now;
  - the Pro label: a 12px zinc-400 pill on zinc-700 before, a Plain status tag now;
  - the test-site strip: 12px before, 13px now;
  - the ✎ that edits the Nickname on Profile: zinc-500 before, zinc-400 now;
  - a Badge's "given for" line, the Badge count on Profile, Send Feedback's reply line and the Invite sheet's line: 12px zinc-500 before (the Invite one in mono type), Caption zinc-400 now.
- **Readable words in Match, Stats and Demo:**
  - Matchup's card: its metric tiles, "vs", "Win probability" and "Model Line" were 10px capitals before; now they're Caption zinc-400, in the words' own capitals, and a long tile label wraps beside its ⓘ rather than being cut short;
  - the Rating chart's dates and Ratings: 11px zinc-500 before, 13px zinc-400 now; the grid and the line stay, as they're marks;
  - the Example tag on a New Player's Match Statistics: a 10px amber capitals pill before, a Warning status tag now;
  - Enter Match's "new" after a name, the W or L on a Match card, the amber tag on a row and the count on Today's Matches: 12px before, 13px now, in the same weights and colours;
  - a Player who opted out of projections, in Matchup's Player search: the row at 40% opacity before; all zinc-400 now, dimmer than a Player who can be picked but readable, with "Opted out of projections" under the name;
  - the score boxes' "0" on Edit a Match: zinc-600 before, zinc-400 now, as in every field;
  - section headings on Stats › Events, Matchup, Edit a Match and Set up: 14px spaced capitals in zinc-500, or 12px, before; the Label style now. Dates, ranks, scores and hints in those screens go from zinc-500 to zinc-400.
- **Readable words in Admin:**
  - the column names of the Matches, Recompute and Audit tables: 12px zinc-500 before; now Caption zinc-400 in medium weight, in their own capitals, as column names aren't section labels. The Event cell and the Audit IDs and details are 13px too;
  - Admin's pills (Active, Voided, Flagged, a Recompute's status, an Audit action and "<N> flagged"): 12px before; now the status tag's shape, each in its own colour. Voided and an Audit action are Plain tags. Flagged and failed stay red: Admin needs a red pill, which the status tag doesn't have;
  - Edit a Match: "Match Date", "Event", "Team 1" and "Team 2" were 12px spaced capitals in zinc-500 or zinc-400; now the Label style. "VS" in 12px zinc-600 is "vs" in Caption, as on Matchup's card. The Win and Loss pills are 13px semibold, in their own capitals ("Win", not "WIN"), and the line under the title and "What happens on Save" are Caption zinc-400;
  - section headings on Club, Roles, Honours, Tags and Club merge: 14px spaced capitals in zinc-300 before; the Label style now. "Vector Admin" in the top bar stays;
  - notes, dates, counts, "Loading…" and the search boxes' placeholders: zinc-500 before, zinc-400 now, and 12px before, Caption now. The Tags page's From and To are field labels, and its placeholders say "Current name" and "New name", which fit a 390px phone. The column names stay on one line; the tables scroll sideways. The ✕ that clears a choice is zinc-400.
- **A Match's page:**
  - before: a "← Back" link, the date and Event in Caption, a card for each Team (the winners with an emerald edge and "Win"), a Scores card with a line a Game, and "Entered by", with no tab bar;
  - now: the top bar titled "Match" with the tab bar under the page, the Event and date, the scoreboard, "Recorded by", and See the Matchup.
  - **Home's Recent Matches:** tapping a row opens its Match's page. The long-press that opened the Matchup is gone, since See the Matchup is on the page. The rows keep their look until they become Match rows.
  - **New:** the big W or L, the scoreboard, and the top bar's title in place of the wordmark.
- **Disputing, editing and accepting from a Match's page:**
  - before: Dispute in the Recorded-for-you card, Edit in Today's Matches, and Accept in the Disputes card; a Match's page showed a Dispute as "<Nickname> says the right result is: …" with when it was raised;
  - now: the page ends with "Dispute the score" or "Edit the score" when the Player can do that, and its Dispute notice says "<Nickname> disputes the score", with Accept for the Recorder. Home's marks and notices replaced the Home cards.
- **Home's Recent Matches:**
  - before: a filter button ("All Matches", which opened a sheet of dates and Events), then up to 20 Matches, each a line of the date, WIN or LOSS, "Rating Δ" and the score, over "with … · vs. …" in small grey words;
  - now: the label "Recent Matches" and the 5 newest Matches as Match rows in a list. The filter is gone. A Disputed Match keeps its mark on a third line until the status tag replaces it.
  - **New:** the Match row in use.
- **Your Matches:**
  - before: none; Home's list was the only one;
  - now: "See all" beside Recent Matches' label (a quiet Small action) opens Your Matches, a page inside the Home tab: the top bar titled "Your Matches", then every Match by month, newest first, each month a Label above a list of Match rows, and "Show more" (a quiet action) while there are older ones, 30 at a time. Back from a Match's page returns to the same place, with the same Matches shown. The Demo has no See all, as it has no Match pages.
- **Home's Rating and Key Drivers:**
  - before: "RATING" centred over the number, a grey line of win and loss dots with the first and last Rating, then "+N in last 10 matches" and "Near community average" in small grey words; three Key Driver cards, each with its own ⓘ, a second number for Form, a sparkline and a grey ring on the one that moved most; then Recent Performance dots and "Next match win probability" with its ⓘ, under a divider;
  - now: one Rating card: "Your Rating" with its ⓘ and a status tag saying how far above or below the Club average it is, with no "Near", the Big number with its change over the last 10 Matches beside it, and the Trajectory across its foot, still a grey line with a win or loss dot on each Match. Key Drivers is one card of three columns with one ⓘ for the three. The Recent Performance dots, the win-probability line, the divider, the sparklines and the ring are gone, here and in the Demo, and Home has two ⓘ. Each ⓘ sheet says it in a few short sentences.
  - **New:** the Good status tag, and an ⓘ sheet with a row for each word it explains. A green line and fill for the Trajectory was tried and dropped: the owner kept the win and loss dots.
- **Marks on Match rows:**
  - before: Today's Matches, a card at the foot of Home listing the Matches you recorded today, each opening the Edit screen, under a countdown to midnight; Recorded for you, a card that opened to list the Matches others recorded for you, with Dispute; the Disputed mark a small amber pill with a border;
  - now: both cards are gone. A Match you recorded today has "Edit · until midnight" under its row in Recent Matches and Your Matches, and a Match with an open Dispute has the Disputed status tag; a row has one at most, Disputed when both apply. A marked Match older than the 5 newest goes at the top of Recent Matches while its mark lasts. Disputing starts from the Match's page. Every Disputed mark is now the Warning status tag. A Match you recorded but didn't play in has no row on your Home; you edit it from its page.
  - **New:** the Edit mark's line, and the Warning status tag in use.
- **What needs the Player, on Home:**
  - before: the Disputes card, which opened to three lists (on Matches you recorded, raised by you, settled in the last 7 days) with a "new" badge and Clear; the Guest Admin's email ask titled "Keep the Club if you lose this phone";
  - now: notices at the top of Home: a Warning notice for each Dispute the Recorder can still accept, with Accept and "See the Match", and a Done notice once for each settled Dispute. The email ask's title is "Add your email", everywhere it shows. A Dispute you raised shows as the Disputed mark on its Match row until it's settled.
  - **In use:** a second quiet action in zinc-300 beside a green one, "See the Match", as Buttons already allows; no new style.

## What changed on 2026-12-31

- **A New Player's Home:**
  - before: a smaller title and grey line, numbered circles beside the three milestones, and "Already played here? Get your history" as a grey link; after a Match, the progress card and the last Event (its name and date, then "Your last Event · N Matches" over a second "Leaderboard" label), with Recent Matches at the very bottom;
  - now: the Title, a Body line in zinc-300, the main button with the plus icon, milestone icons, and "Played here before?" as a row at the bottom. After a Match: the main button with the plus icon, the progress card, Recent Matches, then "Your last Event" with See it, a Caption line saying which Event and how many Matches they played, and its Leaderboard. Stats opens on Events from See it.
  - **New:** a main button with an icon. **In use:** the milestone icon, Start's ways-in row, and 16px semibold for a title in a card, as the choose-one rows have it.
- **The Club switcher:**
  - before: a small list with a grey edge, 14px rows, and "Start another Club" in grey after a divider; its field had Cancel and Start side by side across the whole width;
  - now: the menu, with the screen below the header dimmed, the open Club in semibold with a check, "Start another Club" in emerald-400 with a plus, and Cancel and Start at the field's end.
- **A closed Club:**
  - before: a grey line across the screen under the header, announced to screen readers on every screen;
  - now: an Information notice with no title, read in place like any other words.
  - **In use:** the menu, and a notice with no title.
- **Enter Match, Steps and Tray:**
  - before: name buttons with a white (zinc-200) outline on the background, the name centred, 19px in Steps and 17px three a row in Tray; a dashed 15px "Search or add" with no icon; the finished Match as two tall blocks, the winners' solid green and the losers' outlined in rose, with WON or LOST and a 64px score; "Submit Match" and "Submit 3 Matches";
  - now: the parts under **Enter Match**: filled name tiles with the softer edge, two a row in both; "Search or add" with a search icon; the summary line, the Tray card and the score pad's numbers filled, with the edge; the finished Match's filled blocks, with the score in the won or lost colour and "Won" or "Lost" for screen readers; "Save Match" and "Save 3 Matches", 56px tall, and the full-width buttons beside it (such as Done and Discard) 56px too, where some were about 60px.
  - **New:** Enter Match's colours for the edge, the fill, a name pill, the court, the kitchen, court lines and the glow, in dark and in light.
