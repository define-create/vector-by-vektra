-- Merge review requests for two Unclaimed Players (#87): after a Club merge,
-- two Players with the same name may both be Unclaimed, so neither side has
-- an Account to keep. Written by hand: db:migrate refuses any DROP, and this
-- one only drops NOT NULL. That loosens the column, and is safe under
-- ADR 0002 because MergeRequest is new in this release: no released code
-- reads it, so a rollback to the last release never meets a null here.
ALTER TABLE "MergeRequest" ALTER COLUMN "keepUserId" DROP NOT NULL;
