# A Club starts with its first Match, Guests included

Someone who finds Vector online wants to see the results of the games they played. Making them create a Club first, with a name, a time zone and an email, puts two new things in front of them before they get anything back. So there is no step for creating a Club. Saving the first Match creates it, named after the person who recorded it ("Ed's games") and set to their phone's time zone, with that person as its Admin. A Guest can do this too. The Club itself stays, because it's what keeps a group's results private (ADR 0004). Only the step of creating one goes.

## Considered Options

- **A "Create a club" form that needs an email** (decided on 2026-12-23): replaced before it was built. It asked for a new idea and an email before showing any value.
- **Players without a Club, or one shared default Club**: rejected. Every Match belongs to one Club, and a shared space would break the privacy each group is promised.
- **Telling a newcomer that their friends already have a Club**: rejected. Vector would have to look across Clubs, which each Club is promised it won't do.

## Consequences

- A Club can depend on one phone. When a Guest starts a Club, they're asked for an email the first time they share its link, on the Club's second Club Day, and at the Guest limit. None of these blocks them. If the phone is lost before an email is added, a Member with an email can ask the Vector Team to make them an Admin.
- A throwaway Club costs very little to make. So a Guest can start 1 Club, and an Account with an email can start 3.
- The same group can end up in two Clubs when a second person arrives without the link. A single line on the first-Match screen tells newcomers to ask for the link. A **Club merge** fixes a split after it happens:
  - one Club absorbs the other, and the Admins of both Clubs agree;
  - everyone who asks for, accepts or makes a Club merge needs an email;
  - Ratings don't change, because a person is one Player across Clubs;
  - Players with the same name, and Matches that may have been recorded twice, go to the Admins to decide, and nothing is merged automatically;
  - a Club merge can't be undone.
- Name lookup when recording has to stay inside the open Club. When a typed name matches more than one Player, the Recorder is asked which one, instead of Vector picking the oldest.
