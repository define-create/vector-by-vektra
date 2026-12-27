-- The Founders Honour (#91), made safer. Only adds (ADR 0002): it replaces
-- the rule's function body and adds one trigger; no table or column changes.
--
-- 1. The rule locks the Account's row first, then reads it again. A list row
--    added at the same moment as the Account gets a Player now waits for it,
--    so one of the two always sees the other and gives the Honour.
-- 2. A Guest that stops being one fills in guestUntil, whichever path clears
--    guestSince, so a Guest made before the cutoff never meets the date rule.

CREATE OR REPLACE FUNCTION vector_give_founders(account_id TEXT) RETURNS VOID
LANGUAGE plpgsql AS $$
DECLARE
  founder_player TEXT;
BEGIN
  -- Also taken by adding a list row (its foreign key), so the two can't pass each other.
  PERFORM 1 FROM "User" WHERE "id" = account_id FOR UPDATE;

  SELECT p."id" INTO founder_player
  FROM "Player" p
  JOIN "User" u ON u."id" = p."userId"
  WHERE u."id" = account_id
    AND p."deletedAt" IS NULL
    AND u."guestSince" IS NULL
    AND u."retiredAt" IS NULL
    AND (
      (u."createdAt" < TIMESTAMP '2027-02-01 05:00:00' AND u."guestUntil" IS NULL)
      OR EXISTS (SELECT 1 FROM "FoundersInclude" f WHERE f."userId" = u."id")
    )
  FOR UPDATE OF p;

  IF founder_player IS NULL THEN
    RETURN;
  END IF;
  IF EXISTS (SELECT 1 FROM "GivenBadge" g WHERE g."playerId" = founder_player AND g."badgeId" = 'honour_founders') THEN
    RETURN;
  END IF;

  INSERT INTO "GivenBadge" ("id", "playerId", "badgeId", "clubId", "givenByUserId", "givenAt")
  VALUES ('founders_' || gen_random_uuid()::TEXT, founder_player, 'honour_founders', NULL, NULL, now() AT TIME ZONE 'UTC');
END;
$$;

CREATE FUNCTION vector_guest_until() RETURNS TRIGGER
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."guestUntil" IS NULL THEN
    NEW."guestUntil" := now() AT TIME ZONE 'UTC';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER guest_until
BEFORE UPDATE OF "guestSince" ON "User"
FOR EACH ROW WHEN (OLD."guestSince" IS NOT NULL AND NEW."guestSince" IS NULL)
EXECUTE FUNCTION vector_guest_until();
