# One Player across many Clubs, one Rating for now

Vector is moving from one club to many **Clubs**. A person who plays in several Clubs is one **Player**: a **Member** of each, with one history and one Claim. For now they also have one **Rating**, calculated from their Matches in every Club. Roles (Admin, Scorekeeper) belong to a Club, and a Member of one Club sees only that Club's Matches and Head-to-Heads. With one Rating, today's Ratings stay exactly as they are when the existing data becomes the Founders Club, and an overall or Club-against-Club ranking stays possible later.

## Considered Options

- **A separate Player in each Club**: rejected. The same person would have two profiles, two histories and two Claims. Joining identities later is much harder than keeping one identity and limiting what each Club shows.
- **A Rating per Club**: deferred, not rejected. Ratings are always recalculated from Matches, so switching later means recalculating, not migrating data.
- **Both a per-Club and an overall Rating**: deferred, because it's more to explain.

## Consequences

- A Club's screens show Ratings partly earned in other Clubs.
- A small private Club that nobody else watches can inflate its Members' Ratings. Those Ratings then show in other Clubs, and would skew any pairing of Players by Rating.
- Ratings in Clubs that share no Players aren't on a common scale, so comparing such Clubs means little.
- Every Match belongs to one Club, so a Match between two Clubs needs its own design.
- Deleting a Club's Matches would change Ratings in other Clubs. So only the Vector Team can delete a Club that has Matches; its Admins can only close it.
- Revisit this when the second to fifth Clubs exist, and before Ratings are used to pair Players.
