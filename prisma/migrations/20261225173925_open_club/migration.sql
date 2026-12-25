-- open club. Only adds (ADR 0002).
-- Each Account remembers its open Club; null means the Founders Club (#78).

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "openClubId" TEXT;
