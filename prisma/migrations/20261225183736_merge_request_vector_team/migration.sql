-- merge request vector team. Written by hand (ADR 0002).
-- A merge review request whose Players share no Club goes to the Vector Team, with no Club (#82). Only relaxes NOT NULL: nothing is removed, and no released code reads this table yet.

-- AlterTable
ALTER TABLE "MergeRequest" ALTER COLUMN "clubId" DROP NOT NULL;
