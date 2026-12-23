-- Clubs, and today's data as the Founders Club (#58). Only adds (ADR 0002).
-- Matches and Events default to the Founders Club, so code from before this
-- release still records into it. Every Player becomes its Member, and every
-- Admin and Scorekeeper keeps that role in it. The account-wide columns stay.

-- CreateEnum
CREATE TYPE "ClubRoleKind" AS ENUM ('admin', 'scorekeeper');

-- AlterTable
ALTER TABLE "Event" ADD COLUMN     "clubId" TEXT NOT NULL DEFAULT 'founders-club';

-- AlterTable
ALTER TABLE "Match" ADD COLUMN     "clubId" TEXT NOT NULL DEFAULT 'founders-club';

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "vectorTeamSince" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "Club" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "timeZone" TEXT NOT NULL,
    "joinTokenHash" TEXT,
    "joinTokenReplacedAt" TIMESTAMP(3),
    "closedAt" TIMESTAMP(3),
    "createdByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Club_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ClubMember" (
    "id" TEXT NOT NULL,
    "clubId" TEXT NOT NULL,
    "playerId" TEXT NOT NULL,
    "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "leftAt" TIMESTAMP(3),

    CONSTRAINT "ClubMember_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ClubRole" (
    "id" TEXT NOT NULL,
    "clubId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "role" "ClubRoleKind" NOT NULL,
    "grantedByUserId" TEXT,
    "since" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ClubRole_pkey" PRIMARY KEY ("id")
);

-- The Founders Club, with the fixed id that lib/clubs.ts and the defaults use.
-- It must exist before Matches and Events can refer to it.
INSERT INTO "Club" ("id", "name", "timeZone") VALUES ('founders-club', 'Founders Club', 'America/New_York');

-- CreateIndex
CREATE UNIQUE INDEX "Club_joinTokenHash_key" ON "Club"("joinTokenHash");

-- CreateIndex
CREATE INDEX "ClubMember_playerId_idx" ON "ClubMember"("playerId");

-- CreateIndex
CREATE UNIQUE INDEX "ClubMember_clubId_playerId_key" ON "ClubMember"("clubId", "playerId");

-- CreateIndex
CREATE INDEX "ClubRole_userId_idx" ON "ClubRole"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "ClubRole_clubId_userId_role_key" ON "ClubRole"("clubId", "userId", "role");

-- AddForeignKey
ALTER TABLE "Match" ADD CONSTRAINT "Match_clubId_fkey" FOREIGN KEY ("clubId") REFERENCES "Club"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Event" ADD CONSTRAINT "Event_clubId_fkey" FOREIGN KEY ("clubId") REFERENCES "Club"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Club" ADD CONSTRAINT "Club_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClubMember" ADD CONSTRAINT "ClubMember_clubId_fkey" FOREIGN KEY ("clubId") REFERENCES "Club"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClubMember" ADD CONSTRAINT "ClubMember_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "Player"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClubRole" ADD CONSTRAINT "ClubRole_clubId_fkey" FOREIGN KEY ("clubId") REFERENCES "Club"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClubRole" ADD CONSTRAINT "ClubRole_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClubRole" ADD CONSTRAINT "ClubRole_grantedByUserId_fkey" FOREIGN KEY ("grantedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Row level security, like every table
ALTER TABLE "Club" ENABLE ROW LEVEL SECURITY;

-- Row level security, like every table
ALTER TABLE "ClubMember" ENABLE ROW LEVEL SECURITY;

-- Row level security, like every table
ALTER TABLE "ClubRole" ENABLE ROW LEVEL SECURITY;

-- Every Player still in use becomes a Member of the Founders Club.
INSERT INTO "ClubMember" ("id", "clubId", "playerId", "joinedAt")
SELECT gen_random_uuid()::text, 'founders-club', "id", "createdAt" FROM "Player" WHERE "deletedAt" IS NULL;

-- Every Admin becomes its Admin.
INSERT INTO "ClubRole" ("id", "clubId", "userId", "role")
SELECT gen_random_uuid()::text, 'founders-club', "id", 'admin' FROM "User" WHERE "role" = 'admin';

-- Every Scorekeeper becomes its Scorekeeper, granted when and by whom it was.
INSERT INTO "ClubRole" ("id", "clubId", "userId", "role", "grantedByUserId", "since")
SELECT gen_random_uuid()::text, 'founders-club', "id", 'scorekeeper', "scorekeeperGrantedByUserId", "scorekeeperSince"
FROM "User" WHERE "scorekeeperSince" IS NOT NULL;
