-- When a Club's join link was first shared (#84), and when a waitlist entry
-- got its one email (#92). Two nullable dates: only adds (ADR 0002).

-- AlterTable
ALTER TABLE "Club" ADD COLUMN     "joinLinkSharedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "WaitlistEntry" ADD COLUMN     "emailedAt" TIMESTAMP(3);
