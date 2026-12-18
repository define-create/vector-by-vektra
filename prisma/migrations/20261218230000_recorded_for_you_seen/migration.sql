-- When an Account last opened "Recorded for you" on the home screen (#46).

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "recordedForYouSeenAt" TIMESTAMP(3);
