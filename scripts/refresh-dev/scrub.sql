-- Scrubs a restored copy of production before it becomes the dev database (#25).
--
-- Runs only in a scratch Postgres on the GitHub runner, after the backup is
-- restored there and feature/dev's migrations are applied. Never run it
-- against production or dev. check.sql then checks the result, and only a
-- copy that passes is loaded into dev.
--
-- Kept: results, Games, dates, Ratings, Rating snapshots, roles and ids.
-- Every text column must also be listed in check.sql.
--
-- Needs DEV_PASSWORD_HASH in the environment: the bcrypt hash of the shared
-- dev password. Run it in one transaction:
--   psql --single-transaction -v ON_ERROR_STOP=1 -f scripts/refresh-dev/scrub.sql

\set ON_ERROR_STOP 1
\getenv dev_password_hash DEV_PASSWORD_HASH
\if :{?dev_password_hash}
\else
  \echo '::error::DEV_PASSWORD_HASH is not set.'
  select 1 / 0;
\endif

set search_path = public;

-- ---------------------------------------------------------------------------
-- What the original text looked like, as hashes only, so check.sql can prove
-- none of it is left. Lives outside public, so it is never dumped.
-- ---------------------------------------------------------------------------
drop schema if exists refresh cascade;
create schema refresh;

create function refresh.fingerprint(v text) returns text
  language sql immutable
  return md5(lower(btrim(v)));

create table refresh.originals (h text primary key);
insert into refresh.originals
select distinct refresh.fingerprint(v)
from (
  select email as v from "User"
  union all select "displayName" from "User"
  union all select handle from "User"
  union all select "displayName" from "Player"
  union all select tag from "Match"
  union all select name from "Event"
  union all select "nameKey" from "Event"
  union all select "newName" from "DisputePlayer"
  union all select "invitedEmail" from "InviteToken"
  union all select name from "Club" where id <> 'founders-club'
) s
where v is not null and btrim(v) <> '';

-- ---------------------------------------------------------------------------
-- Made-up names. 32 x 32 unique "Adjective Animal" names, then numbered.
-- ---------------------------------------------------------------------------
create function refresh.person_name(n bigint) returns text
  language sql immutable
  return (
    with w as (
      select
        array['Agile','Bold','Breezy','Brisk','Calm','Cheery','Clever','Dapper',
              'Daring','Eager','Fearless','Feisty','Gentle','Hardy','Jolly','Keen',
              'Lively','Lucky','Mellow','Nimble','Plucky','Quick','Quiet','Rapid',
              'Sharp','Spry','Steady','Sunny','Swift','Tidy','Witty','Zesty'] as adj,
        array['Badger','Beaver','Bison','Condor','Cougar','Coyote','Falcon','Ferret',
              'Gecko','Heron','Ibis','Jackal','Koala','Lemur','Lynx','Marmot',
              'Moose','Narwhal','Ocelot','Otter','Panda','Pelican','Puffin','Quokka',
              'Raccoon','Salmon','Stork','Tapir','Toucan','Walrus','Wombat','Yak'] as animal
    )
    -- Pairs (n mod 32, (n mod 32 + n div 32) mod 32) are unique for n < 1024.
    select adj[1 + n % 32] || ' ' || animal[1 + ((n % 32) + (n / 32)) % 32]
           || case when n >= 1024 then ' ' || (n / 1024 + 1)::text else '' end
    from w
  );

-- 20 x 10 unique "Place Kind" Event names, then numbered.
create function refresh.event_name(n bigint) returns text
  language sql immutable
  return (
    with w as (
      select
        array['Bayview','Brookside','Cedar','Clearwater','Copper','Fairway','Granite',
              'Harbor','Hilltop','Lakeside','Maple','Meadow','Northgate','Oakridge',
              'Pinecrest','Riverside','Summit','Sunset','Westfield','Willow'] as place,
        array['Open','Social','Ladder','Round Robin','Classic','Shootout','Mixer',
              'Cup','Invitational','Challenge'] as kind
    )
    select place[1 + n % 20] || ' ' || kind[1 + (n / 20) % 10]
           || case when n >= 200 then ' ' || (n / 200 + 1)::text else '' end
    from w
  );

-- ---------------------------------------------------------------------------
-- Players: made-up display names, in order of creation.
-- ---------------------------------------------------------------------------
create table refresh.player_names as
select id, refresh.person_name(row_number() over (order by "createdAt", id) - 1) as name
from "Player";

update "Player" p
set "displayName" = n.name
from refresh.player_names n
where n.id = p.id;

-- ---------------------------------------------------------------------------
-- Accounts: the linked Player's made-up name, or a new one; a handle and an
-- email made from it; the shared dev password; no tokens.
-- ---------------------------------------------------------------------------
create table refresh.user_names as
select u.id,
       coalesce(
         pn.name,
         refresh.person_name(
           (select count(*) from "Player")
           + row_number() over (partition by pn.name is null order by u."createdAt", u.id) - 1
         )
       ) as name
from "User" u
left join "Player" p on p."userId" = u.id
left join refresh.player_names pn on pn.id = p.id;

-- Handles and emails are unique: clear them first, so a new value can never
-- collide with an old one mid-update.
update "User" set handle = 'scrub-' || id, email = 'scrub-' || id || '@scrub.invalid';

update "User" u
set "displayName" = n.name,
    -- The app's own slug rule (app/api/auth/register/route.ts).
    handle = lower(regexp_replace(n.name, '[^A-Za-z0-9]', '', 'g')),
    email = lower(regexp_replace(n.name, '[^A-Za-z0-9]', '', 'g')) || '@dev.invalid',
    "passwordHash" = :'dev_password_hash',
    "emailVerificationToken" = null,
    "emailVerificationTokenExpiry" = null,
    "passwordResetToken" = null,
    "passwordResetTokenExpiresAt" = null
from refresh.user_names n
where n.id = u.id;

-- ---------------------------------------------------------------------------
-- Clubs: named as the app names them, after whoever started them ("Bold
-- Badger's games"), numbered when one Account started more; "Club 1" and on
-- with no one. A Club's name is often a person's. The Founders Club keeps its.
-- ---------------------------------------------------------------------------
update "Club" c
set name = n.name
from (
  select c.id,
         case
           when u.id is null then 'Club ' || row_number() over (partition by u.id is null order by c."createdAt", c.id)
           else u."displayName" || '''s games'
                || case when row_number() over (partition by u.id order by c."createdAt", c.id) > 1
                        then ' ' || row_number() over (partition by u.id order by c."createdAt", c.id)
                        else '' end
         end as name
  from "Club" c
  left join "User" u on u.id = c."createdByUserId"
  where c.id <> 'founders-club'
) n
where n.id = c.id;

-- ---------------------------------------------------------------------------
-- New names proposed in Disputes: made-up ones, after the Accounts' names.
-- ---------------------------------------------------------------------------
update "DisputePlayer" d
set "newName" = n.name
from (
  select id, refresh.person_name(
           (select count(*) from "Player") + (select count(*) from "User")
           + row_number() over (order by id) - 1
         ) as name
  from "DisputePlayer"
  where "newName" is not null
) n
where n.id = d.id;

-- ---------------------------------------------------------------------------
-- Tags and Events: each distinct Tag becomes a made-up Event name, the same
-- Tag always the same name, numbered in order of first use. An Event's name is
-- the Tag on its Matches, so both get the same made-up name.
-- ---------------------------------------------------------------------------
create table refresh.tag_names as
select tag, refresh.event_name(row_number() over (order by first_used, md5(tag)) - 1) as name
from (
  select tag, min(used) as first_used
  from (
    select tag, "matchDate" as used from "Match"
    union all select name, "createdAt" from "Event"
  ) u
  where tag is not null and btrim(tag) <> ''
  group by tag
) t;

update "Match" m
set tag = t.name
from refresh.tag_names t
where t.tag = m.tag;

-- Name keys are unique: clear them first, so a new one can't collide mid-update.
update "Event" set "nameKey" = 'scrub-' || id;
update "Event" e
set name = t.name, "nameKey" = lower(t.name)
from refresh.tag_names t
where t.tag = e.name;

-- ---------------------------------------------------------------------------
-- Free text: cleared. Working links: deleted.
-- ---------------------------------------------------------------------------
update "RatingRun" set notes = null where notes is not null;
update "Dispute" set note = null where note is not null;
update "GivenBadge" set note = null where note is not null; -- typed by an Admin, and can name someone (#90)
update "AuditEvent" set metadata = null where metadata is not null;
delete from "MatchupShare";
delete from "PodiumShare"; -- working links, and names as they were (#106)
delete from "InviteToken";
delete from "EmailCode";
delete from "WaitlistEntry"; -- emails left under "Start your club" (#76)
update "Club" set "joinTokenHash" = null where "joinTokenHash" is not null;
update "User" set "deviceSecretHash" = null where "deviceSecretHash" is not null;

-- Only the hashes of the originals stay, for check.sql.
drop table refresh.player_names, refresh.user_names, refresh.tag_names;
