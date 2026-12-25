-- club limit. Only adds (ADR 0002).
-- How many Clubs an Account may start (#83); null means the usual limit.

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "clubLimit" INTEGER;
