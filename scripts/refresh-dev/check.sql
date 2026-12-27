-- Checks a scrubbed copy before it can become the dev database (#25).
--
-- Runs twice: on the scratch copy after scrub.sql, and inside the transaction
-- that replaces dev, as the last thing before it commits. Any problem fails
-- the run, and that transaction rolls back, leaving dev as it was.
--
-- Needs refresh.originals: hashes of the original names, emails, handles and
-- Tags (scrub.sql makes it). Prints only table and column names and counts,
-- never a value: the logs are public.

\set ON_ERROR_STOP 1
set search_path = public;

create temp table refresh_problems (problem text not null);

-- ---------------------------------------------------------------------------
-- The coverage list: every text column in public, and what the scrub does
-- with it. A schema change that adds a text column fails the refresh until
-- the column is added here, and to scrub.sql if it can hold personal data.
--
--   safe      ids, hashes of ids, system values: copied as is.
--   scrubbed  replaced by scrub.sql.
--   cleared   set to null by scrub.sql.
--   deleted   the table is emptied by scrub.sql.
-- ---------------------------------------------------------------------------
create temp table refresh_coverage (tbl text, col text, treatment text);
insert into refresh_coverage values
  ('User', 'id', 'safe'),
  ('User', 'email', 'scrubbed'),
  ('User', 'emailVerificationToken', 'cleared'),
  ('User', 'passwordResetToken', 'cleared'),
  ('User', 'handle', 'scrubbed'),
  ('User', 'displayName', 'scrubbed'),
  ('User', 'passwordHash', 'scrubbed'),
  ('User', 'scorekeeperGrantedByUserId', 'safe'),
  ('User', 'deviceSecretHash', 'cleared'),
  ('User', 'openClubId', 'safe'),

  ('Player', 'id', 'safe'),
  ('Player', 'userId', 'safe'),
  ('Player', 'displayName', 'scrubbed'),

  ('Match', 'id', 'safe'),
  ('Match', 'enteredByUserId', 'safe'),
  ('Match', 'tag', 'scrubbed'),
  ('Match', 'flagReason', 'safe'),        -- set by the app, e.g. anomaly:high_volume
  ('Match', 'fingerprint', 'safe'),       -- Player ids, date and scores
  ('Match', 'replacesMatchId', 'safe'),
  ('Match', 'clubId', 'safe'),

  ('Event', 'id', 'safe'),
  ('Event', 'name', 'scrubbed'),
  ('Event', 'nameKey', 'scrubbed'),
  ('Event', 'createdByUserId', 'safe'),
  ('Event', 'clubId', 'safe'),

  ('RosterEntry', 'id', 'safe'),
  ('RosterEntry', 'eventId', 'safe'),
  ('RosterEntry', 'playerId', 'safe'),
  ('RosterEntry', 'addedByUserId', 'safe'),

  ('Dispute', 'id', 'safe'),
  ('Dispute', 'matchId', 'safe'),
  ('Dispute', 'raisedByUserId', 'safe'),
  ('Dispute', 'note', 'cleared'),         -- typed by a Player
  ('Dispute', 'settledByUserId', 'safe'),
  ('Dispute', 'correctionMatchId', 'safe'),

  ('DisputePlayer', 'id', 'safe'),
  ('DisputePlayer', 'disputeId', 'safe'),
  ('DisputePlayer', 'playerId', 'safe'),
  ('DisputePlayer', 'newName', 'scrubbed'),

  ('MatchParticipant', 'id', 'safe'),
  ('MatchParticipant', 'matchId', 'safe'),
  ('MatchParticipant', 'playerId', 'safe'),

  ('Game', 'id', 'safe'),
  ('Game', 'matchId', 'safe'),

  ('RatingRun', 'id', 'safe'),
  ('RatingRun', 'notes', 'cleared'),      -- typed by an admin
  ('RatingRun', 'replayScope', 'safe'),   -- full or incremental
  ('RatingRun', 'fromMatchId', 'safe'),

  ('RatingSnapshot', 'id', 'safe'),
  ('RatingSnapshot', 'runId', 'safe'),
  ('RatingSnapshot', 'playerId', 'safe'),
  ('RatingSnapshot', 'matchId', 'safe'),

  ('AuditEvent', 'id', 'safe'),
  ('AuditEvent', 'entityId', 'safe'),
  ('AuditEvent', 'adminUserId', 'safe'),
  ('AuditEvent', 'clubId', 'safe'),
  ('AuditEvent', 'metadata', 'cleared'),  -- names, Tags and notes

  ('MatchupShare', 'id', 'deleted'),
  ('MatchupShare', 'tokenHash', 'deleted'),
  ('MatchupShare', 'createdByUserId', 'deleted'),
  ('MatchupShare', 'snapshotJson', 'deleted'),
  ('PodiumShare', 'id', 'deleted'),
  ('PodiumShare', 'tokenHash', 'deleted'),
  ('PodiumShare', 'createdByUserId', 'deleted'),
  ('PodiumShare', 'snapshotJson', 'deleted'),

  ('InviteToken', 'id', 'deleted'),
  ('InviteToken', 'tokenHash', 'deleted'),
  ('InviteToken', 'playerId', 'deleted'),
  ('InviteToken', 'invitedByUserId', 'deleted'),
  ('InviteToken', 'invitedEmail', 'deleted'),
  ('InviteToken', 'claimedByUserId', 'deleted'),
  ('InviteToken', 'clubId', 'deleted'),

  ('Club', 'id', 'safe'),
  ('Club', 'name', 'scrubbed'),
  ('Club', 'timeZone', 'safe'),
  ('Club', 'joinTokenHash', 'cleared'),
  ('Club', 'createdByUserId', 'safe'),
  ('Club', 'mergedIntoId', 'safe'),

  ('ClubMergeRequest', 'id', 'safe'),
  ('ClubMergeRequest', 'fromClubId', 'safe'),
  ('ClubMergeRequest', 'intoClubId', 'safe'),
  ('ClubMergeRequest', 'requestedByUserId', 'safe'),
  ('ClubMergeRequest', 'decidedByUserId', 'safe'),

  ('ClubMergeNotice', 'id', 'safe'),
  ('ClubMergeNotice', 'userId', 'safe'),
  ('ClubMergeNotice', 'fromClubId', 'safe'),
  ('ClubMergeNotice', 'intoClubId', 'safe'),

  ('ClubMember', 'id', 'safe'),
  ('ClubMember', 'clubId', 'safe'),
  ('ClubMember', 'playerId', 'safe'),

  ('ClubRole', 'id', 'safe'),
  ('ClubRole', 'clubId', 'safe'),
  ('ClubRole', 'userId', 'safe'),
  ('ClubRole', 'grantedByUserId', 'safe'),

  ('EmailCode', 'id', 'deleted'),
  ('EmailCode', 'email', 'deleted'),
  ('EmailCode', 'codeHash', 'deleted'),
  ('EmailCode', 'tokenHash', 'deleted'),

  ('MergeRequest', 'id', 'safe'),
  ('MergeRequest', 'clubId', 'safe'),
  ('MergeRequest', 'keepUserId', 'safe'),
  ('MergeRequest', 'keepPlayerId', 'safe'),
  ('MergeRequest', 'mergeUserId', 'safe'),
  ('MergeRequest', 'mergePlayerId', 'safe'),
  ('MergeRequest', 'reason', 'safe'),          -- set by the app, never a name
  ('MergeRequest', 'decidedByUserId', 'safe'),

  ('RecordedTwice', 'id', 'safe'),
  ('RecordedTwice', 'clubId', 'safe'),
  ('RecordedTwice', 'firstMatchId', 'safe'),
  ('RecordedTwice', 'secondMatchId', 'safe'),
  ('RecordedTwice', 'keptByUserId', 'safe'),

  ('Badge', 'id', 'safe'),
  ('Badge', 'name', 'safe'),               -- Vector's list, set by migrations
  ('Badge', 'description', 'safe'),        -- Vector's list, set by migrations
  ('GivenBadge', 'id', 'safe'),
  ('GivenBadge', 'playerId', 'safe'),
  ('GivenBadge', 'badgeId', 'safe'),
  ('GivenBadge', 'clubId', 'safe'),
  ('GivenBadge', 'givenByUserId', 'safe'),
  ('GivenBadge', 'takenBackByUserId', 'safe'),
  ('GivenBadge', 'note', 'cleared'),       -- typed by an Admin, and can name someone
  ('FoundersInclude', 'userId', 'safe'),

  ('WaitlistEntry', 'id', 'deleted'),
  ('WaitlistEntry', 'email', 'deleted'),

  ('_prisma_migrations', 'id', 'safe'),
  ('_prisma_migrations', 'checksum', 'safe'),
  ('_prisma_migrations', 'migration_name', 'safe'),
  ('_prisma_migrations', 'logs', 'safe');

-- Every column that can hold text: strings, json, bytea, arrays and other
-- non-enum types. Enums, numbers, booleans and dates can't hold personal text.
create temp table refresh_text_columns as
select c.relname::text as tbl, a.attname::text as col, t.typcategory = 'S' as is_string
from pg_attribute a
join pg_class c on c.oid = a.attrelid
join pg_namespace ns on ns.oid = c.relnamespace
join pg_type t on t.oid = a.atttypid
where ns.nspname = 'public'
  and c.relkind in ('r', 'p')
  and a.attnum > 0 and not a.attisdropped
  and t.typcategory in ('S', 'U', 'A');

insert into refresh_problems
select format('Text column %I.%I isn''t in the coverage list in scripts/refresh-dev/check.sql. Add it, and scrub it in scrub.sql if it can hold personal data.', tbl, col)
from refresh_text_columns tc
where not exists (select 1 from refresh_coverage cv where cv.tbl = tc.tbl and cv.col = tc.col);

insert into refresh_problems
select format('The coverage list names %I.%I, which isn''t a text column in the schema.', tbl, col)
from refresh_coverage cv
where not exists (select 1 from refresh_text_columns tc where tc.tbl = cv.tbl and tc.col = cv.col);

insert into refresh_problems
select format('Unknown treatment %L for %I.%I in the coverage list.', treatment, tbl, col)
from refresh_coverage
where treatment not in ('safe', 'scrubbed', 'cleared', 'deleted');

-- ---------------------------------------------------------------------------
-- Leftovers, looked for in every text column of every table.
-- ---------------------------------------------------------------------------
do $$
declare
  r record;
  n bigint;
begin
  for r in select tc.tbl, tc.col, tc.is_string, cv.treatment
           from refresh_text_columns tc
           join refresh_coverage cv using (tbl, col)
  loop
    if r.treatment = 'cleared' then
      execute format('select count(*) from %I where %I is not null', r.tbl, r.col) into n;
      if n > 0 then
        insert into refresh_problems values (format('%I.%I should be empty, but %s rows still have a value.', r.tbl, r.col, n));
      end if;
    end if;

    -- An email address on any domain but the reserved .invalid one.
    execute format($q$
      select count(*) from %I
      where %I is not null
        and exists (
          select 1 from regexp_matches(%I::text, '[a-z0-9._%%+-]+@([a-z0-9-]+\.)+([a-z]{2,})', 'gi') m
          where lower(m[2]) <> 'invalid')
    $q$, r.tbl, r.col, r.col) into n;
    if n > 0 then
      insert into refresh_problems values (format('%I.%I: %s rows hold a real-looking email address.', r.tbl, r.col, n));
    end if;

    -- A whole value that was a name, email, handle or Tag in production.
    if r.is_string then
      execute format($q$
        select count(*) from %I
        where %I is not null
          and md5(lower(btrim(%I))) in (select h from refresh.originals)
      $q$, r.tbl, r.col, r.col) into n;
      if n > 0 then
        insert into refresh_problems values (format('%I.%I: %s rows still hold an original name, email, handle or Tag.', r.tbl, r.col, n));
      end if;
    end if;
  end loop;

  for r in select distinct tbl from refresh_coverage where treatment = 'deleted' loop
    execute format('select count(*) from %I', r.tbl) into n;
    if n > 0 then
      insert into refresh_problems values (format('%I should be empty, but has %s rows.', r.tbl, n));
    end if;
  end loop;
end
$$;

insert into refresh_problems
select format('Accounts have %s different password hashes; they should all share the dev password.', count(distinct "passwordHash"))
from "User"
having count(distinct "passwordHash") > 1;

insert into refresh_problems
select format('%s Account emails aren''t on the .invalid domain.', count(*))
from "User"
where email !~ '^[a-z0-9]+@dev\.invalid$'
having count(*) > 0;

-- ---------------------------------------------------------------------------
-- Supabase's Data API roles must not be able to read any table. The scratch
-- Postgres has no such roles, so this only checks something in dev.
-- ---------------------------------------------------------------------------
insert into refresh_problems
select format('The %s role can read %I through the Data API.', r.rolname, c.relname)
from pg_class c
join pg_namespace ns on ns.oid = c.relnamespace
cross join pg_roles r
where ns.nspname = 'public'
  and c.relkind in ('r', 'p', 'v', 'm')
  and r.rolname in ('anon', 'authenticated')
  and has_table_privilege(r.oid, c.oid, 'SELECT');

-- Lets a test run prove that a failed check leaves dev as it was.
\getenv force_fail REFRESH_FORCE_FAIL
\if :{?force_fail}
insert into refresh_problems values ('Failed on purpose (REFRESH_FORCE_FAIL is set).');
\endif

-- Report, then fail if anything was found.
\pset format unaligned
\pset tuples_only on
select '::error::' || problem from refresh_problems order by problem;
select format('Scrub checks: %s text columns, %s problems.',
              (select count(*) from refresh_text_columns),
              (select count(*) from refresh_problems));
do $$
begin
  if exists (select 1 from refresh_problems) then
    raise exception 'refresh checks failed';
  end if;
end
$$;

drop table refresh_problems, refresh_coverage, refresh_text_columns;
\pset format aligned
\pset tuples_only off
