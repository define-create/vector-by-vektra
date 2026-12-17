-- Replaces the dev database with a scrubbed copy (#25). Run by the Refresh
-- dev workflow from its work folder, in one transaction:
--   psql "$DEV" --single-transaction -v ON_ERROR_STOP=1 -f load-dev.sql
-- Any error, including a failed check, rolls everything back, leaving dev as
-- it was. The work folder holds:
--   scrubbed.sql   pg_dump of the scrubbed scratch copy, CREATE SCHEMA removed
--   originals.txt  hashes of the original text, from scrub.sql
--   check.sql      scripts/refresh-dev/check.sql

\set ON_ERROR_STOP 1

drop schema if exists public cascade;
create schema public;
\i scrubbed.sql
-- The dump empties the search path for its own statements.
set search_path = public;

-- Supabase's Data API roles get nothing in dev, whether or not the Data API
-- is on. check.sql checks this.
do $$
declare
  r text;
begin
  foreach r in array array['anon', 'authenticated'] loop
    if exists (select 1 from pg_roles where rolname = r) then
      execute format('revoke all on schema public from %I', r);
      execute format('revoke all on all tables in schema public from %I', r);
      execute format('revoke all on all sequences in schema public from %I', r);
      execute format('revoke all on all functions in schema public from %I', r);
    end if;
  end loop;
end
$$;

create schema refresh;
create table refresh.originals (h text primary key);
\copy refresh.originals from 'originals.txt'

\i check.sql

drop schema refresh cascade;
