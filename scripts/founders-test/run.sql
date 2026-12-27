-- Tests the Founders Honour's rule (#91) on made-up data. CI runs it in the
-- Migration check job, on a throwaway database with every migration applied.
-- Everything happens in one transaction that is rolled back, but never point
-- it at a real database: it writes test rows.
--   psql "$THROWAWAY" -X -q -v ON_ERROR_STOP=1 -f scripts/founders-test/run.sql

\set ON_ERROR_STOP 1
begin;

-- Fails unless exactly these of the test's Players (ids starting p_) hold the
-- Founders Honour, not taken back.
create function pg_temp.expect_founders(step text, want text) returns void
language plpgsql as $$
declare
  got text;
begin
  select coalesce(string_agg("playerId", ',' order by "playerId"), '') into got
  from "GivenBadge"
  where "badgeId" = 'honour_founders' and "takenBackAt" is null and "playerId" like 'p\_%';
  if got is distinct from want then
    raise exception 'Founders, %: expected [%], got [%]', step, want, got;
  end if;
  raise notice 'ok: %', step;
end
$$;

-- Before the migration's data step would run: Accounts on both sides of the
-- cutoff (the end of January 31, 2027 in New York is 05:00 UTC on February 1).
insert into "User" (id, email, handle, "displayName", "passwordHash", "createdAt", "guestSince", "guestUntil", "retiredAt")
values
  ('u_early',    'early@example.com',    'early',    'Avery',  'x', '2026-06-01 12:00', null, null, null),
  ('u_last',     'last@example.com',     'last',     'Blair',  'x', '2027-02-01 04:59', null, null, null),
  ('u_late',     'late@example.com',     'late',     'Cam',    'x', '2027-02-01 05:00', null, null, null),
  ('u_guest',    'g1@guest.invalid',     'guest1',   'Dana',   'x', '2026-06-01 12:00', '2026-06-01 12:00', null, null),
  ('u_exguest',  'exguest@example.com',  'exguest',  'Emery',  'x', '2026-06-01 12:00', null, '2026-07-01 12:00', null),
  ('u_retired',  'retired@example.com',  'retired',  'Finley', 'x', '2026-06-01 12:00', null, null, '2026-07-01 12:00'),
  ('u_noplayer', 'noplayer@example.com', 'noplayer', 'Gray',   'x', '2026-06-01 12:00', null, null, null),
  ('u_removed',  'removed@example.com',  'removed',  'Harper', 'x', '2026-06-01 12:00', null, null, null),
  ('u_listed',   'listed@example.com',   'listed',   'Indy',   'x', '2027-03-01 12:00', null, null, null),
  ('u_later',    'later@example.com',    'later',    'Jules',  'x', '2027-03-01 12:00', null, null, null),
  ('u_listguest','g2@guest.invalid',     'guest2',   'Kai',    'x', '2027-03-01 12:00', '2027-03-01 12:00', null, null);

insert into "Player" (id, "userId", "displayName", claimed, "deletedAt")
values
  ('p_early',     'u_early',     'Avery',  true, null),
  ('p_last',      'u_last',      'Blair',  true, null),
  ('p_late',      'u_late',      'Cam',    true, null),
  ('p_guest',     'u_guest',     'Dana',   true, null),
  ('p_exguest',   'u_exguest',   'Emery',  true, null),
  ('p_retired',   'u_retired',   'Finley', true, null),
  ('p_removed',   'u_removed',   'Harper', true, '2026-08-01 12:00'),
  ('p_listed',    'u_listed',    'Indy',   true, null),
  ('p_later',     'u_later',     'Jules',  true, null),
  ('p_listguest', 'u_listguest', 'Kai',    true, null),
  ('p_unclaimed', null,          'Lee',    false, null);

insert into "FoundersInclude" ("userId") values ('u_listed'), ('u_listguest');

-- Linking those Players and adding those rows already ran the triggers. Start
-- from none, as the data step does on a database where nobody holds it yet.
delete from "GivenBadge" where "badgeId" = 'honour_founders' and "playerId" like 'p\_%';

-- The migration's data step.
select vector_give_founders(id) from "User";
select pg_temp.expect_founders('the data step: before the cutoff, or on the list; no Guests, ex-Guests, retired or removed', 'p_early,p_last,p_listed');

select vector_give_founders(id) from "User";
select pg_temp.expect_founders('running the data step again gives nobody a second one', 'p_early,p_last,p_listed');
do $$ begin
  if (select count(*) from "GivenBadge" where "badgeId" = 'honour_founders' and "playerId" like 'p\_%') <> 3 then
    raise exception 'Founders: running the data step again made new rows';
  end if;
  if exists (select 1 from "GivenBadge" where "badgeId" = 'honour_founders' and ("clubId" is not null or "givenByUserId" is not null)) then
    raise exception 'Founders: it should show in every Club, given by Vector';
  end if;
end $$;

-- An eligible Account gets a Player later, here by an Admin's link to an Unclaimed one.
update "Player" set "userId" = 'u_noplayer', claimed = true where id = 'p_unclaimed';
select pg_temp.expect_founders('an eligible Account that gets a Player later', 'p_early,p_last,p_listed,p_unclaimed');

-- A row added to the list takes effect at once.
insert into "FoundersInclude" ("userId") values ('u_later');
select pg_temp.expect_founders('a row added to the list, for an Account made after the cutoff', 'p_early,p_last,p_later,p_listed,p_unclaimed');

-- A row for an Account that already holds it changes nothing.
insert into "FoundersInclude" ("userId") values ('u_early');
select pg_temp.expect_founders('a row for an Account that already holds it', 'p_early,p_last,p_later,p_listed,p_unclaimed');

-- A Guest on the list gets it once they add an email; a Guest not on it never does.
update "User" set "guestSince" = null, "guestUntil" = '2027-03-02 12:00' where id in ('u_listguest', 'u_guest');
select pg_temp.expect_founders('a Guest on the list who adds an email, and not a Guest who isn''t on it', 'p_early,p_last,p_later,p_listed,p_listguest,p_unclaimed');

-- Taken back by hand, it stays taken back when the Player changes later.
update "GivenBadge" set "takenBackAt" = '2027-03-03 12:00' where "playerId" = 'p_early' and "badgeId" = 'honour_founders';
update "Player" set "deletedAt" = '2027-03-04 12:00' where id = 'p_early';
update "Player" set "deletedAt" = null where id = 'p_early';
select pg_temp.expect_founders('one taken back by hand isn''t given again', 'p_last,p_later,p_listed,p_listguest,p_unclaimed');

-- Removing a row from the list takes nothing back.
delete from "FoundersInclude" where "userId" = 'u_later';
select pg_temp.expect_founders('removing a row from the list takes nothing back', 'p_last,p_later,p_listed,p_listguest,p_unclaimed');

-- A Player made for an Account made after the cutoff, not on the list, gets nothing.
insert into "User" (id, email, handle, "displayName", "passwordHash", "createdAt")
values ('u_late2', 'late2@example.com', 'late2', 'Morgan', 'x', '2027-03-05 12:00');
insert into "Player" (id, "userId", "displayName", claimed) values ('p_late2', 'u_late2', 'Morgan', true);
select pg_temp.expect_founders('a new Player for an Account made after the cutoff', 'p_last,p_later,p_listed,p_listguest,p_unclaimed');

-- An eligible Account's first Player, made at sign-up or when joining a Club.
insert into "User" (id, email, handle, "displayName", "passwordHash", "createdAt")
values ('u_signup', 'signup@example.com', 'signup', 'Noor', 'x', '2027-01-31 23:00');
insert into "Player" (id, "userId", "displayName", claimed) values ('p_signup', 'u_signup', 'Noor', true);
select pg_temp.expect_founders('an eligible Account''s first Player, made at sign-up', 'p_last,p_later,p_listed,p_listguest,p_signup,p_unclaimed');

-- On the list first, with no Player yet: it comes with the Player.
insert into "User" (id, email, handle, "displayName", "passwordHash", "createdAt")
values ('u_listfirst', 'listfirst@example.com', 'listfirst', 'Oak', 'x', '2027-03-06 12:00');
insert into "FoundersInclude" ("userId") values ('u_listfirst');
select pg_temp.expect_founders('on the list with no Player yet', 'p_last,p_later,p_listed,p_listguest,p_signup,p_unclaimed');
insert into "Player" (id, "userId", "displayName", claimed) values ('p_listfirst', 'u_listfirst', 'Oak', true);
select pg_temp.expect_founders('on the list, then a Player', 'p_last,p_later,p_listed,p_listfirst,p_listguest,p_signup,p_unclaimed');

-- A Guest made before the cutoff stops being one by any path, even one that
-- forgets guestUntil: the database fills it in, and it's no Founder.
insert into "User" (id, email, handle, "displayName", "passwordHash", "createdAt", "guestSince")
values ('u_guest3', 'g3@guest.invalid', 'guest3', 'Pat', 'x', '2026-06-01 12:00', '2026-06-01 12:00');
insert into "Player" (id, "userId", "displayName", claimed) values ('p_guest3', 'u_guest3', 'Pat', true);
update "User" set "guestSince" = null, email = 'pat@example.com' where id = 'u_guest3';
do $$ begin
  if (select "guestUntil" from "User" where id = 'u_guest3') is null then
    raise exception 'Founders: clearing guestSince should fill in guestUntil';
  end if;
end $$;
select pg_temp.expect_founders('a Guest who stops being one without guestUntil set', 'p_last,p_later,p_listed,p_listfirst,p_listguest,p_signup,p_unclaimed');

rollback;
