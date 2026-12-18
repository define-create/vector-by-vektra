-- Disputes: a Player's proposal of the right result for a Match (#47).

-- CreateEnum
CREATE TYPE "DisputeStatus" AS ENUM ('open', 'accepted', 'adjusted', 'rejected');

-- AlterEnum
ALTER TYPE "AuditActionType" ADD VALUE 'raise_dispute';

-- CreateTable
CREATE TABLE "Dispute" (
    "id" TEXT NOT NULL,
    "matchId" TEXT NOT NULL,
    "raisedByUserId" TEXT NOT NULL,
    "raisedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "team1Score" INTEGER NOT NULL,
    "team2Score" INTEGER NOT NULL,
    "note" TEXT,
    "status" "DisputeStatus" NOT NULL DEFAULT 'open',
    "settledByUserId" TEXT,
    "settledAt" TIMESTAMP(3),
    "correctionMatchId" TEXT,

    CONSTRAINT "Dispute_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DisputePlayer" (
    "id" TEXT NOT NULL,
    "disputeId" TEXT NOT NULL,
    "team" INTEGER NOT NULL,
    "playerId" TEXT,
    "newName" TEXT,

    CONSTRAINT "DisputePlayer_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Dispute_matchId_idx" ON "Dispute"("matchId");

-- CreateIndex
CREATE INDEX "Dispute_raisedByUserId_idx" ON "Dispute"("raisedByUserId");

-- CreateIndex
CREATE UNIQUE INDEX "dispute_open_per_match" ON "Dispute"("matchId") WHERE ("status" = 'open');

-- CreateIndex
CREATE INDEX "DisputePlayer_disputeId_idx" ON "DisputePlayer"("disputeId");

-- CreateIndex
CREATE INDEX "DisputePlayer_playerId_idx" ON "DisputePlayer"("playerId");

-- AddForeignKey
ALTER TABLE "Dispute" ADD CONSTRAINT "Dispute_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "Match"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Dispute" ADD CONSTRAINT "Dispute_raisedByUserId_fkey" FOREIGN KEY ("raisedByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Dispute" ADD CONSTRAINT "Dispute_settledByUserId_fkey" FOREIGN KEY ("settledByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Dispute" ADD CONSTRAINT "Dispute_correctionMatchId_fkey" FOREIGN KEY ("correctionMatchId") REFERENCES "Match"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DisputePlayer" ADD CONSTRAINT "DisputePlayer_disputeId_fkey" FOREIGN KEY ("disputeId") REFERENCES "Dispute"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DisputePlayer" ADD CONSTRAINT "DisputePlayer_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "Player"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Row-level security, as on every other table. Prisma doesn't model it.
ALTER TABLE "Dispute" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "DisputePlayer" ENABLE ROW LEVEL SECURITY;
