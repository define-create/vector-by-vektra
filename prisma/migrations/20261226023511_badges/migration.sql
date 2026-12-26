-- Badges and given badges (#90), and two audit actions for Honours. Only adds
-- (ADR 0002): two new tables, a new enum, and new enum values.

-- CreateEnum
CREATE TYPE "BadgeKind" AS ENUM ('achievement', 'honour', 'supporter');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "AuditActionType" ADD VALUE 'give_honour';
ALTER TYPE "AuditActionType" ADD VALUE 'take_back_honour';

-- CreateTable
CREATE TABLE "Badge" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "kind" "BadgeKind" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Badge_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GivenBadge" (
    "id" TEXT NOT NULL,
    "playerId" TEXT NOT NULL,
    "badgeId" TEXT NOT NULL,
    "clubId" TEXT,
    "givenByUserId" TEXT,
    "givenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "takenBackAt" TIMESTAMP(3),
    "takenBackByUserId" TEXT,

    CONSTRAINT "GivenBadge_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "GivenBadge_playerId_takenBackAt_idx" ON "GivenBadge"("playerId", "takenBackAt");

-- CreateIndex
CREATE INDEX "GivenBadge_clubId_takenBackAt_idx" ON "GivenBadge"("clubId", "takenBackAt");

-- AddForeignKey
ALTER TABLE "GivenBadge" ADD CONSTRAINT "GivenBadge_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "Player"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GivenBadge" ADD CONSTRAINT "GivenBadge_badgeId_fkey" FOREIGN KEY ("badgeId") REFERENCES "Badge"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GivenBadge" ADD CONSTRAINT "GivenBadge_clubId_fkey" FOREIGN KEY ("clubId") REFERENCES "Club"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GivenBadge" ADD CONSTRAINT "GivenBadge_givenByUserId_fkey" FOREIGN KEY ("givenByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GivenBadge" ADD CONSTRAINT "GivenBadge_takenBackByUserId_fkey" FOREIGN KEY ("takenBackByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Row level security, like every table
ALTER TABLE "Badge" ENABLE ROW LEVEL SECURITY;

-- Row level security, like every table
ALTER TABLE "GivenBadge" ENABLE ROW LEVEL SECURITY;
