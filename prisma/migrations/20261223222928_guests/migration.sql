-- guests. Only adds (ADR 0002): three nullable columns on User for Guests (#60).

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "deviceSecretHash" TEXT,
ADD COLUMN     "guestSince" TIMESTAMP(3),
ADD COLUMN     "retiredAt" TIMESTAMP(3);

-- CreateIndex
CREATE UNIQUE INDEX "User_deviceSecretHash_key" ON "User"("deviceSecretHash");
