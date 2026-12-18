-- Events as records (#36). Matches keep their "tag" text as the link.

-- CreateTable
CREATE TABLE "Event" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "nameKey" TEXT NOT NULL,
    "createdByUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Event_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Event_nameKey_key" ON "Event"("nameKey");

-- AddForeignKey
ALTER TABLE "Event" ADD CONSTRAINT "Event_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Row-level security, as on the baseline's tables. Prisma doesn't model it.
ALTER TABLE "Event" ENABLE ROW LEVEL SECURITY;

-- Backfill: one Event per name key among the Tags in use.
-- - The name key is lib/name-key.ts's rule. The spaces listed are JavaScript's,
--   so the app looks up the same key this writes.
-- - The creator and time are those of the earliest Match, void or not: a
--   corrected Match is a void one plus a replacement recorded later.
-- - The name is the spelling on the earliest Match that isn't void. A Tag left
--   only on void Matches gets no Event: it was corrected or renamed away.
WITH tagged AS (
    SELECT "tag", "enteredByUserId", "createdAt", "voidedAt", "id",
           lower(btrim(regexp_replace("tag", '[\s\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]+', ' ', 'g'))) AS key
    FROM "Match"
    WHERE "tag" IS NOT NULL
), names AS (
    SELECT DISTINCT ON (key) key, "tag" AS name
    FROM tagged
    WHERE key <> '' AND "voidedAt" IS NULL
    ORDER BY key, "createdAt", "id"
), firsts AS (
    SELECT DISTINCT ON (key) key, "enteredByUserId", "createdAt"
    FROM tagged
    ORDER BY key, "createdAt", "id"
)
INSERT INTO "Event" ("id", "name", "nameKey", "createdByUserId", "createdAt")
SELECT gen_random_uuid()::text, names.name, names.key, firsts."enteredByUserId", firsts."createdAt"
FROM names
JOIN firsts USING (key);
