-- The Disputes card remembers when it was last opened and cleared (#52). Only adds.

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "disputesClearedAt" TIMESTAMP(3),
ADD COLUMN     "disputesSeenAt" TIMESTAMP(3);
