-- The Founders Honour (#91). Only adds (ADR 0002): a nullable column on User,
-- the Founders include list, the Founders Badge, the rule as a database
-- function with the triggers that run it, and the step that gives it to
-- everyone eligible now.
--
-- Who is a Founder: an Account with a Player, not a Guest and not retired,
-- that was made by the end of January 31, 2027 in New York (timestamps are
-- naive UTC, so before 2027-02-01 05:00) and was never a Guest, or that is on
-- the include list. A Guest on the list gets it once they add an email.
--
-- The rule lives here, not in the app, so it holds however an Account gets a
-- Player (joining, an Invite, an Admin's link, adding an email, a first
-- Match) and when a row is added to the list in the database dashboard. It's
-- given once per Player: a Player who has ever held it, even one taken back
-- by hand, doesn't get it again. scripts/founders-test checks it in CI.

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "guestUntil" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "FoundersInclude" (
    "userId" TEXT NOT NULL,
    "addedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FoundersInclude_pkey" PRIMARY KEY ("userId")
);

-- AddForeignKey
ALTER TABLE "FoundersInclude" ADD CONSTRAINT "FoundersInclude_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Row level security, like every table
ALTER TABLE "FoundersInclude" ENABLE ROW LEVEL SECURITY;

-- The Badge: first in Vector's list, shown in every Club, never given by an Admin.
INSERT INTO "Badge" ("id", "name", "description", "kind", "position", "oneHolder", "adminsCanGive") VALUES
  ('honour_founders', 'Founders', 'Here from the start.', 'honour', 0, false, false)
ON CONFLICT ("id") DO NOTHING;

-- The rule, for one Account. Does nothing unless the Account is a Founder,
-- has a live Player, and that Player has never held the Founders Honour. The
-- Player's row is locked, so two calls at once give it once.
CREATE FUNCTION vector_give_founders(account_id TEXT) RETURNS VOID
LANGUAGE plpgsql AS $$
DECLARE
  founder_player TEXT;
BEGIN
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

-- A Player gets an Account, or comes back from being removed.
CREATE FUNCTION vector_founders_on_player() RETURNS TRIGGER
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."userId" IS NOT NULL AND NEW."deletedAt" IS NULL THEN
    PERFORM vector_give_founders(NEW."userId");
  END IF;
  RETURN NULL;
END;
$$;

CREATE TRIGGER founders_on_player
AFTER INSERT OR UPDATE OF "userId", "deletedAt" ON "Player"
FOR EACH ROW EXECUTE FUNCTION vector_founders_on_player();

-- A row is added to the include list.
CREATE FUNCTION vector_founders_on_include() RETURNS TRIGGER
LANGUAGE plpgsql AS $$
BEGIN
  PERFORM vector_give_founders(NEW."userId");
  RETURN NULL;
END;
$$;

CREATE TRIGGER founders_on_include
AFTER INSERT ON "FoundersInclude"
FOR EACH ROW EXECUTE FUNCTION vector_founders_on_include();

-- A Guest adds an email (only an Account on the include list can then qualify).
CREATE FUNCTION vector_founders_on_guest_email() RETURNS TRIGGER
LANGUAGE plpgsql AS $$
BEGIN
  PERFORM vector_give_founders(NEW."id");
  RETURN NULL;
END;
$$;

CREATE TRIGGER founders_on_guest_email
AFTER UPDATE OF "guestSince" ON "User"
FOR EACH ROW WHEN (OLD."guestSince" IS NOT NULL AND NEW."guestSince" IS NULL)
EXECUTE FUNCTION vector_founders_on_guest_email();

-- Everyone who is a Founder now. Running it again gives nobody a second one.
SELECT vector_give_founders("id") FROM "User";
