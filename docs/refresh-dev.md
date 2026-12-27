# Refreshing the dev database

The dev database holds a copy of production with everything personal replaced. Local development and the test site use it. It changes only when you refresh it. How dev fits with the other environments: [environments.md](environments.md).

## Running a refresh

1. Go to **GitHub → Actions → Refresh dev → Run workflow**.
2. Set **Use workflow from** to `feature/dev`. The run refuses any other branch, because dev must get `feature/dev`'s migrations.
3. Start it. It takes about two minutes.

A refresh **replaces everything in dev**, including any test data you added. When it finishes, the run's summary shows:
- production's counts at backup time next to dev's;
- the migrations dev now has;
- the made-up emails of the admin Accounts.

Every Account's password is the shared dev password. It's in the password manager as **Vector dev shared login**, and in the `DEV_SHARED_PASSWORD` secret.

## What it does

The workflow is `.github/workflows/refresh-dev.yml`.

1. **Backs up production**, using the same step as the nightly backup (artifact `prod-backup-refresh-dev-<timestamp>`).
2. **Restores the backup** into a scratch Postgres on the GitHub runner.
3. **Applies `feature/dev`'s pending migrations** to that copy.
4. **Scrubs the copy** (`scripts/refresh-dev/scrub.sql`):
   - Player names become made-up names, such as "Swift Otter".
   - An Account takes its Player's made-up name, with a handle and an `@dev.invalid` email made from it.
   - Passwords all become the shared dev password, and reset and verification tokens are cleared.
   - Each distinct Tag becomes a made-up Event name, such as "Harbor Open". The same Tag always gets the same name.
   - Each Club except the Founders Club is named after whoever started it, by their made-up name, such as "Swift Otter's games", numbered if they started more than one.
   - Rating run notes and audit event details are cleared.
   - Invite tokens, Matchup shares and sign-in codes are deleted. Club join links and Guests' device secrets are cleared, so a Guest copied from production can't sign in on dev.
   - Results, Games, dates, Ratings, Rating snapshots, roles and ids are kept.
5. **Checks the scrubbed copy** (`scripts/refresh-dev/check.sql`).
6. **Replaces dev in one transaction.** The transaction drops dev's tables, loads the scrubbed copy and runs the checks again. It commits only if they pass, so a failure at any point leaves dev as it was.

Unscrubbed data exists only on the runner, which is discarded when the run ends. It never reaches dev. The logs show counts, table and column names and made-up emails, never a row.

## The checks

- **Coverage:** `check.sql` lists every text column in the schema, each marked `safe`, `scrubbed`, `cleared` or `deleted`. Any column not on the list fails the refresh.
- **Leftovers:**
  - no email address outside `.invalid`, in any text column;
  - no original name, email, handle or Tag left in any column;
  - every `cleared` column is empty, and every `deleted` table is empty;
  - all Accounts share one password hash.
- **Data API:** Supabase's `anon` and `authenticated` roles can't read any table in dev.

CI runs the scrub and the checks on made-up data on every push (`scripts/refresh-dev/test.sh`).

## When you add a text column

A migration that adds a text column fails CI until the column is in the coverage list in `check.sql`.
- If it can hold anything personal (names, emails, free text, Tag-like labels), scrub it in `scrub.sql`, and mark it `scrubbed` or `cleared`.
- If it holds only ids or values the app sets itself, mark it `safe`.
