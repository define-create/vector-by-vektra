-- "Recorded twice?" (#87): pairs of live Matches in one Club with the same
-- Teams, Club Day and score, for an Admin to Void one or keep both.
-- Only adds (ADR 0002): a new table.

-- CreateTable
CREATE TABLE "RecordedTwice" (
    "id" TEXT NOT NULL,
    "clubId" TEXT NOT NULL,
    "firstMatchId" TEXT NOT NULL,
    "secondMatchId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "keptAt" TIMESTAMP(3),
    "keptByUserId" TEXT,

    CONSTRAINT "RecordedTwice_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "RecordedTwice_clubId_keptAt_idx" ON "RecordedTwice"("clubId", "keptAt");

-- CreateIndex
CREATE UNIQUE INDEX "RecordedTwice_firstMatchId_secondMatchId_key" ON "RecordedTwice"("firstMatchId", "secondMatchId");

-- AddForeignKey
ALTER TABLE "RecordedTwice" ADD CONSTRAINT "RecordedTwice_clubId_fkey" FOREIGN KEY ("clubId") REFERENCES "Club"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecordedTwice" ADD CONSTRAINT "RecordedTwice_firstMatchId_fkey" FOREIGN KEY ("firstMatchId") REFERENCES "Match"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecordedTwice" ADD CONSTRAINT "RecordedTwice_secondMatchId_fkey" FOREIGN KEY ("secondMatchId") REFERENCES "Match"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecordedTwice" ADD CONSTRAINT "RecordedTwice_keptByUserId_fkey" FOREIGN KEY ("keptByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Row level security, like every table
ALTER TABLE "RecordedTwice" ENABLE ROW LEVEL SECURITY;
