-- Club merge (#86): a Club can be marked as merged into another, Club merge
-- requests wait for an answer, and each absorbed Member gets a one-time notice.
-- Only adds (ADR 0002): new nullable columns, new tables, one enum value.

-- CreateEnum
CREATE TYPE "ClubMergeOutcome" AS ENUM ('accepted', 'declined', 'withdrawn');

-- AlterEnum
ALTER TYPE "AuditActionType" ADD VALUE 'merge_club';

-- AlterTable
ALTER TABLE "Club" ADD COLUMN     "mergedAt" TIMESTAMP(3),
ADD COLUMN     "mergedIntoId" TEXT;

-- CreateTable
CREATE TABLE "ClubMergeRequest" (
    "id" TEXT NOT NULL,
    "fromClubId" TEXT NOT NULL,
    "intoClubId" TEXT NOT NULL,
    "requestedByUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decidedAt" TIMESTAMP(3),
    "decidedByUserId" TEXT,
    "outcome" "ClubMergeOutcome",

    CONSTRAINT "ClubMergeRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ClubMergeNotice" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "fromClubId" TEXT NOT NULL,
    "intoClubId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "seenAt" TIMESTAMP(3),

    CONSTRAINT "ClubMergeNotice_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ClubMergeRequest_fromClubId_decidedAt_idx" ON "ClubMergeRequest"("fromClubId", "decidedAt");

-- CreateIndex
CREATE INDEX "ClubMergeRequest_intoClubId_decidedAt_idx" ON "ClubMergeRequest"("intoClubId", "decidedAt");

-- CreateIndex
CREATE UNIQUE INDEX "ClubMergeNotice_userId_fromClubId_key" ON "ClubMergeNotice"("userId", "fromClubId");

-- AddForeignKey
ALTER TABLE "Club" ADD CONSTRAINT "Club_mergedIntoId_fkey" FOREIGN KEY ("mergedIntoId") REFERENCES "Club"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClubMergeRequest" ADD CONSTRAINT "ClubMergeRequest_fromClubId_fkey" FOREIGN KEY ("fromClubId") REFERENCES "Club"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClubMergeRequest" ADD CONSTRAINT "ClubMergeRequest_intoClubId_fkey" FOREIGN KEY ("intoClubId") REFERENCES "Club"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClubMergeRequest" ADD CONSTRAINT "ClubMergeRequest_requestedByUserId_fkey" FOREIGN KEY ("requestedByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClubMergeRequest" ADD CONSTRAINT "ClubMergeRequest_decidedByUserId_fkey" FOREIGN KEY ("decidedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClubMergeNotice" ADD CONSTRAINT "ClubMergeNotice_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClubMergeNotice" ADD CONSTRAINT "ClubMergeNotice_fromClubId_fkey" FOREIGN KEY ("fromClubId") REFERENCES "Club"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClubMergeNotice" ADD CONSTRAINT "ClubMergeNotice_intoClubId_fkey" FOREIGN KEY ("intoClubId") REFERENCES "Club"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Row level security, like every table
ALTER TABLE "ClubMergeRequest" ENABLE ROW LEVEL SECURITY;

-- Row level security, like every table
ALTER TABLE "ClubMergeNotice" ENABLE ROW LEVEL SECURITY;
