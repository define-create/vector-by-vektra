// For tests only: part of Vector's list of Honours, as the migration adds it
// (#90), plus a Badge Admins can't give (Founders, #91) and an Achievement.

import type { Row } from "./fake-prisma";

export const TEST_BADGES: Row[] = [
  { id: "honour_founders", name: "Founders", description: "Here from the start.", kind: "honour", position: 0, oneHolder: false, adminsCanGive: false },
  { id: "honour_club_champion", name: "Club Champion", description: "Won the Club's own championship.", kind: "honour", position: 20, oneHolder: true, adminsCanGive: true },
  { id: "honour_most_improved", name: "Most Improved", description: "The biggest step up, as the Club sees it.", kind: "honour", position: 60, oneHolder: false, adminsCanGive: true },
  { id: "honour_good_sport", name: "Good Sport", description: "Plays the right way.", kind: "honour", position: 70, oneHolder: false, adminsCanGive: true },
  { id: "achievement_ten_wins", name: "Ten Wins", description: null, kind: "achievement", position: 500, oneHolder: false, adminsCanGive: false },
];
