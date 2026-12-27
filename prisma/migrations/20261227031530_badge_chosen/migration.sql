-- Players choose which 2 of their Badges show beside their name (#111). Only
-- adds (ADR 0002): a nullable time on each given badge, when its holder chose
-- to show it. Empty means not chosen; existing rows stay empty.

-- AlterTable
ALTER TABLE "GivenBadge" ADD COLUMN     "chosenAt" TIMESTAMP(3);
