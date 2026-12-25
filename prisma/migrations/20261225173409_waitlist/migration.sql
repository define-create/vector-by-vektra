-- waitlist. Only adds (ADR 0002).
-- "Start your club, coming soon" keeps the emails it was left (#76).

-- CreateTable
CREATE TABLE "WaitlistEntry" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WaitlistEntry_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "WaitlistEntry_email_key" ON "WaitlistEntry"("email");

-- Row level security, like every table
ALTER TABLE "WaitlistEntry" ENABLE ROW LEVEL SECURITY;
