-- An Invite remembers the Club it was made in, so claiming it makes you a
-- Member of that Club. Only adds (ADR 0002): a nullable column and its
-- foreign key. Existing Invites stay empty, which means the Founders Club,
-- the only Club when they were made.

-- AlterTable
ALTER TABLE "InviteToken" ADD COLUMN     "clubId" TEXT;

-- AddForeignKey
ALTER TABLE "InviteToken" ADD CONSTRAINT "InviteToken_clubId_fkey" FOREIGN KEY ("clubId") REFERENCES "Club"("id") ON DELETE SET NULL ON UPDATE CASCADE;
