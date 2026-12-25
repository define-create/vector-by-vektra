-- event club key. Only adds (ADR 0002).
-- Tags are unique within their Club (#81); the app-wide key on nameKey stays until a later release.

-- CreateIndex
CREATE UNIQUE INDEX "Event_clubId_nameKey_key" ON "Event"("clubId", "nameKey");
