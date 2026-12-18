-- The Roster of an Event (#38).

-- CreateEnum
CREATE TYPE "RosterSource" AS ENUM ('added', 'recorded');

-- CreateTable
CREATE TABLE "RosterEntry" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "playerId" TEXT NOT NULL,
    "addedByUserId" TEXT NOT NULL,
    "addedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "source" "RosterSource" NOT NULL,

    CONSTRAINT "RosterEntry_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "RosterEntry_playerId_idx" ON "RosterEntry"("playerId");

-- CreateIndex
CREATE INDEX "RosterEntry_addedAt_idx" ON "RosterEntry"("addedAt");

-- CreateIndex
CREATE UNIQUE INDEX "RosterEntry_eventId_playerId_key" ON "RosterEntry"("eventId", "playerId");

-- AddForeignKey
ALTER TABLE "RosterEntry" ADD CONSTRAINT "RosterEntry_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RosterEntry" ADD CONSTRAINT "RosterEntry_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "Player"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RosterEntry" ADD CONSTRAINT "RosterEntry_addedByUserId_fkey" FOREIGN KEY ("addedByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Row-level security, as on every other table. Prisma doesn't model it.
ALTER TABLE "RosterEntry" ENABLE ROW LEVEL SECURITY;
