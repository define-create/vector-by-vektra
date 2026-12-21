-- Daily reminders to Admins about open Disputes, and expiry (#52). Only adds.

-- AlterEnum
ALTER TYPE "DisputeStatus" ADD VALUE 'expired';

-- AlterTable
ALTER TABLE "Dispute" ADD COLUMN     "lastRemindedAt" TIMESTAMP(3),
ADD COLUMN     "remindersSent" INTEGER NOT NULL DEFAULT 0;
