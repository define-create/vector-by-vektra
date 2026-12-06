# Migrations only add, so going back is a code-only rollback

A release may add tables, columns, enum values and indexes to the production database, but it never drops, renames or narrows anything that the code running in production still uses. A removal ships in a later release, once no deployed version reads the old shape. This lets us undo a bad release with Vercel's Instant Rollback alone: the previous code still works against the newer schema. There is only one production database and one person releasing, so a rollback must be quick and safe under pressure, without writing a reverse migration on the spot.

## Considered Options

- **Reverse ("down") migrations for every change**: rejected. They are rarely tested, Prisma doesn't generate them, and running one under pressure risks losing the data the release wrote.
- **Restore from a backup to undo a release**: kept for disasters only. It throws away every Match recorded since the backup.

## Consequences

- A rename takes two releases: add the new column and write to both, then drop the old one later.
- A new column that the old code doesn't know about must be nullable or have a default, so that the old code can still insert rows.
