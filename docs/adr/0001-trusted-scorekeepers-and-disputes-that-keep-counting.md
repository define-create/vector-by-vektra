# Trusted Scorekeepers, and Disputes that keep the Match counting

To make recording Matches less effort, someone other than the Players needs to record most of them, usually one person at an Event. We let **Scorekeepers** do this: Accounts an Admin has trusted to record Matches they did not play in. Their Matches count immediately, with no confirmation from the other Players. A Player who thinks a Match is wrong raises a **Dispute** with the result they say is right. The disputed Match keeps counting until the Recorder (while their correction window is open) or an Admin settles it. Most Players are Unclaimed and have no Account, so they could never confirm anything. This also matches how the club already works, and how other apps treat results entered by an organiser.

## Considered Options

- **Opponent confirmation before a Match counts** (DUPR self-reported, UTR): rejected. Most opponents can't confirm, so Matches would wait forever. It also adds work for exactly the people we are trying to save effort for.
- **Confirmed automatically if nobody objects in time** (USTA, Playtomic, PickleballTournaments): rejected for the same reason. It only helps when the opponents have the app open.
- **Any Account may record anyone's Match**: rejected. Nobody could dispute on behalf of Unclaimed Players, so they would be unprotected.
- **A disputed Match stops counting until settled** (DUPR removes rejected Matches): rejected. A losing Player could make a loss disappear just by disputing.

## Consequences

- An Admin has to give out the Scorekeeper permission and keep an eye on it.
- Ratings can briefly include a wrong result while a Dispute is open, and they are recomputed when it is settled.
