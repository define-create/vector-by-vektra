-- audit club. Only adds (ADR 0002).
-- Each audit entry records its Club, so each Club's Admins see only their own; older entries are the Founders Club's (#79).

-- AlterTable
ALTER TABLE "AuditEvent" ADD COLUMN     "clubId" TEXT DEFAULT 'founders-club';
