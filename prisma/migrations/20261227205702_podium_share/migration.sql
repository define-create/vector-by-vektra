-- A shared Podium (#106): a new table, frozen snapshots behind token links. Only adds (ADR 0002).

-- CreateTable
CREATE TABLE "PodiumShare" (
    "id" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "createdByUserId" TEXT NOT NULL,
    "snapshotJson" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "viewCount" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "PodiumShare_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PodiumShare_tokenHash_key" ON "PodiumShare"("tokenHash");

-- AddForeignKey
ALTER TABLE "PodiumShare" ADD CONSTRAINT "PodiumShare_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Row level security, like every table
ALTER TABLE "PodiumShare" ENABLE ROW LEVEL SECURITY;
