-- The Scorekeeper permission on an Account (#40).

-- AlterEnum
ALTER TYPE "AuditActionType" ADD VALUE 'grant_scorekeeper';
ALTER TYPE "AuditActionType" ADD VALUE 'remove_scorekeeper';

-- AlterEnum
ALTER TYPE "AuditEntityType" ADD VALUE 'Account';

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "scorekeeperGrantedByUserId" TEXT,
ADD COLUMN     "scorekeeperSince" TIMESTAMP(3);

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_scorekeeperGrantedByUserId_fkey" FOREIGN KEY ("scorekeeperGrantedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
