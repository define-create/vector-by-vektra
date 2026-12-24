# Guests: Accounts without an email

Most people who play never made an Account. They had to give an email, verify it and set a password before seeing anything, and that kept them out. Now a newcomer gets in with only a name. Vector creates a **Guest**, an Account with no email, kept on the device it was made on. Adding an email later, by typing a 6-digit code sent to it with no password, turns it into an ordinary Account. Newcomers still get an Account rather than none, because recording, Disputes and Claims need to know who did them (ADR 0001).

## Considered Options

- **No Account at all for viewing and recording**: rejected. A Match needs a Recorder, and a Dispute needs someone who raised it.
- **An email first, made easier with a code instead of a password**: used as the way to add an email later. Rejected as the way in, because asking for an email before showing anything is the barrier itself.
- **A Guest's Matches count only once another Player confirms them**: rejected for the reasons in ADR 0001. Most Players can't confirm anything.

## Consequences

- A Guest is lost with its device or browser data unless an email was added. Its Player and Matches stay, and an Admin can reconnect them.
- A throwaway Guest costs nothing to make, so:
  - a Guest can record at most 3 Matches per Club Day in each Club;
  - joining a Club needs that Club's link or QR code.
- A Claim still needs an Invite or an Admin, so typing a name never hands over a Player's history.
- A Guest can add an email that already has an Account. Once the code proves it's theirs, the Guest's work moves into that Account. When the Guest's Player came from an Invite and the Account's Player has Matches of its own, or the two Players were in the same Match, an Admin decides instead. Otherwise the two Players are merged, and the Account's email is told.
