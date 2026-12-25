-- Leaving, removing, closing and deleting Clubs (#85). Only adds (ADR 0002):
-- a nullable deletedAt on Club, and new audit kinds for those changes.

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "AuditActionType" ADD VALUE 'leave_club';
ALTER TYPE "AuditActionType" ADD VALUE 'remove_member';
ALTER TYPE "AuditActionType" ADD VALUE 'close_club';
ALTER TYPE "AuditActionType" ADD VALUE 'delete_club';

-- AlterEnum
ALTER TYPE "AuditEntityType" ADD VALUE 'Club';

-- AlterTable
ALTER TABLE "Club" ADD COLUMN     "deletedAt" TIMESTAMP(3);
