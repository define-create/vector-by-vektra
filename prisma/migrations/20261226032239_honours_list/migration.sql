-- Vector's list of Honours (#90): Admins choose from it instead of typing a
-- name. Only adds (ADR 0002): three Badge columns, a note on each given
-- badge, and the list's rows. Changing the list later is another migration.

-- AlterTable
ALTER TABLE "Badge" ADD COLUMN     "adminsCanGive" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "oneHolder" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "position" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "GivenBadge" ADD COLUMN     "note" TEXT;

-- The list, in the order Badges show. Founders (#91) comes before all of them.
INSERT INTO "Badge" ("id", "name", "description", "kind", "position", "oneHolder", "adminsCanGive") VALUES
  ('honour_club_legend', 'Club Legend', 'A long and lasting contribution: the Club''s highest Honour.', 'honour', 10, false, true),
  ('honour_club_champion', 'Club Champion', 'Won the Club''s own championship.', 'honour', 20, true, true),
  ('honour_player_of_the_season', 'Player of the Season', 'The Club''s standout Player this season.', 'honour', 30, true, true),
  ('honour_rookie_of_the_year', 'Rookie of the Year', 'The Club''s best newcomer.', 'honour', 40, true, true),
  ('honour_player_of_the_day', 'Player of the Day', 'The Club''s standout Player of the day.', 'honour', 50, true, true),
  ('honour_most_improved', 'Most Improved', 'The biggest step up, as the Club sees it.', 'honour', 60, false, true),
  ('honour_good_sport', 'Good Sport', 'Fair line calls, grace in defeat, plays the right way.', 'honour', 70, false, true),
  ('honour_welcomer', 'Welcomer', 'Makes new Players feel at home, and brings people in.', 'honour', 80, false, true),
  ('honour_mentor', 'Mentor', 'Helps others improve their game.', 'honour', 90, false, true),
  ('honour_organiser', 'Organiser', 'Runs sessions, Events or the schedule.', 'honour', 100, false, true),
  ('honour_court_crew', 'Court Crew', 'Sets up nets, keeps score: the work behind the scenes.', 'honour', 110, false, true)
ON CONFLICT ("id") DO NOTHING;
