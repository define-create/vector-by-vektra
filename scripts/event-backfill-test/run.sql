-- Tests the Event migration's backfill (#36) on made-up data. CI runs it in
-- the Migration check job, on an empty throwaway database. Never point it at a
-- real one: it creates the whole schema and writes test rows.
--   psql "$THROWAWAY" -X -v ON_ERROR_STOP=1 -f scripts/event-backfill-test/run.sql

\set ON_ERROR_STOP 1
\ir ../../prisma/migrations/0_baseline/migration.sql
\ir data.sql
\ir ../../prisma/migrations/20261218120000_event/migration.sql
\ir check.sql
