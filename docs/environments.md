# Environments, credentials and procedures

Vector runs in three places: your machine, the test site (staging) and production. Each has its own database rules and its own login secrets. This document says what lives where and why, how to change it, and the steps for releasing, going back, restoring production and refreshing dev.

The decisions behind it are in spec #16. The rule that makes going back safe is [ADR 0002](adr/0002-migrations-only-add-so-a-rollback-is-code-only.md): migrations only ever add.

The GitHub workflows (CI, Nightly backup, Release DB, Refresh dev) run in the repo's **Actions** tab on GitHub: https://github.com/define-create/vector-by-vektra/actions. Vercel only builds and hosts the site.

## The environments

| | Local | Staging (the test site) | Production |
|---|---|---|---|
| Code | your machine | `feature/dev`, at Vercel's fixed branch URL | `main` |
| Database | dev | dev | production |
| Who can see it | you | anyone with the URL. Every page has a "Test site, not real results" strip and is hidden from search engines | everyone |
| Email | goes to you (`TEST_EMAIL_TO`) | goes to you, links point to staging | real recipients |
| Login session secret | its own | its own | its own |

Other branches' Previews work like staging: dev database, strip, email to you, at their own Vercel URL.

**Why:**
- **Local and staging use dev** so that you and coding agents can record Matches, create Players and try every write flow without touching real results. Production is changed only by the app's real users, the workflows and you in the Supabase dashboard.
- **Staging is public** so that you can send the link to a club member without setting up access. The strip and the noindex stop it being mistaken for the real app or found by search. The dev data is scrubbed, so there's nothing personal to show.
- **Email goes to you outside production** so that testing can never reach a real person. If `TEST_EMAIL_TO` isn't set, no email is sent at all.
- **Separate session secrets.** A session token carries the Account's id and role, and the app trusts it without checking the database again. Every copied Account in dev shares a known password. With a shared secret, anyone who logged in on staging as a copied Admin could use that token on production.
- **Rate-limit counters** are kept apart by environment. All environments share one Upstash database, and each limiter's key starts with the environment's name, so testing on staging can't lock anyone out of production.

The app works out where it's running in one place, `lib/environment.ts`. Nothing else reads Vercel's environment variables directly.

## The databases

Two Supabase projects on the Free plan: **production** and **dev**. The Free plan allows two active projects, so a third isn't possible.

- **Production** holds the real data. Its schema changes only through the Release DB workflow.
- **Dev** holds a scrubbed copy of production: made-up names and emails, one shared password, no free text. Results, dates and Ratings are real. It changes only when you refresh it (see [Refreshing dev](#refreshing-dev)) or when you and agents test against it. Test data is welcome there. A refresh replaces it all.

## Credentials

| Credential | Where it lives | Why there |
|---|---|---|
| **Production owner login** (`postgres`) | GitHub secret `PROD_DATABASE_URL` (Release DB, Nightly backup, Refresh dev's backup step). Vercel Production scope: `DATABASE_URL`, `DIRECT_URL`. Your password manager | Only the live app and the workflows need to write to production. No file on your machine can, so a mistake, a lost laptop or a leaked env file can't damage it. |
| **Production read-only login** (`vector_readonly`) | `.env.prod-readonly` on your machine (`READONLY_DATABASE_URL`). Your password manager | Lets you and agents check live data without any way to write. See [the read-only login](#the-read-only-login). |
| **Dev login** (`postgres` on the dev project) | `.env.local` (`DATABASE_URL`, `DIRECT_URL`). Vercel Preview scope: `DATABASE_URL`, `DIRECT_URL`. GitHub secret `DEV_DATABASE_URL` (Refresh dev, keep-alive) | Everything that isn't production uses dev. |
| **Backup passphrase** | GitHub secret `BACKUP_PASSPHRASE`. Your password manager, as **Vector backup passphrase** | The repo is public and so are its artifacts. Only this passphrase protects the backups. |
| **Shared dev password** for every copied Account | GitHub secret `DEV_SHARED_PASSWORD`. Your password manager, as **Vector dev shared login** | Lets you log in on staging as any Account to test roles. It's never in the repo. |
| **Session secrets** (`NEXTAUTH_SECRET`) | Production: Vercel Production scope. Staging and Previews: Vercel Preview scope. Local: `.env.local` | One per environment, see above. Each Club's join link is made from it: changing it signs everyone out and changes every join link, so printed QR codes stop working. Local and Previews share the dev database, so opening Admin → Join link in one changes dev's link for the other. |

**Which connection string goes where:**
- `DATABASE_URL` is always the **transaction pooler** (port 6543) with `?pgbouncer=true&connection_limit=…`. The app uses it.
- `DIRECT_URL` is always the **session pooler** (port 5432). Prisma's CLI uses it for migrations.
- The GitHub secrets and `READONLY_DATABASE_URL` are **session pooler** strings (port 5432). GitHub's runners only have IPv4, and the direct connection needs IPv6.

**Other variables:**
- `NEXTAUTH_URL`: production's URL in Production scope. For staging, a Preview variable limited to the `feature/dev` branch, set to staging's URL. `localhost` in `.env.local`.
- `TEST_EMAIL_TO`: `.env.local` and Vercel Preview scope only, never Production.
- `RESEND_API_KEY`, `EMAIL_FROM`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` and `CRON_SECRET` didn't change with #16.

`.env.example` lists every variable with the database it must point at.

## Changing things

### A Vercel variable

1. Vercel → the project → **Settings → Environment Variables**. Not the **Environments** page, which only lists the environments.
2. Click **⋯** next to the variable → **Edit**. Tick the scopes it applies to: Production, Preview, or both. A Preview variable can be limited to one branch.
3. Save. Vercel offers to redeploy. A change only takes effect on a new deployment.
   - For production, redeploy the current production deployment.
   - For staging, push to `feature/dev`, or redeploy its latest deployment.

Never tick Production on a dev value, or Preview on a production value.

### A GitHub secret

Run `gh secret set NAME`. It asks for the value without showing it. `gh secret list` shows the names. Workflows read the new value on their next run.

### A database password

- **Production owner:** Supabase → the production project → **Project Settings → Database → Reset database password**.
  - Production can't reach its database until Vercel has the new password, so do it at a quiet time.
  - Then update, straight away: Vercel Production `DATABASE_URL` and `DIRECT_URL`, then redeploy production; GitHub `PROD_DATABASE_URL`; your password manager.
- **Dev:** the same on the dev project. Then update `.env.local`, Vercel Preview `DATABASE_URL` and `DIRECT_URL` (then redeploy staging), GitHub `DEV_DATABASE_URL`, and your password manager.
- **Read-only login:** see below.

### A session secret

Generate one with `openssl rand -base64 32` and set it in one scope only. Everyone signed in to that environment is signed out.

### The backup passphrase

1. Run `gh secret set BACKUP_PASSPHRASE`.
2. Save the new passphrase in your password manager.
3. Keep the old one too: backups made before the change still need it, for the 90 days they're kept.

### The shared dev password

Run `gh secret set DEV_SHARED_PASSWORD` and update your password manager. It applies from the next refresh.

### Making staging private

Vercel → **Settings → Deployment Protection → Vercel Authentication**, on for Previews. It's off on purpose, so that you can share staging, and nothing on it is personal.

### Founders

The Founders Honour goes to every Account made by the end of January 31, 2027 (New York time), and to every Account on the include list (#91).

- **Adding a Founder:** in the Supabase dashboard, add a row to `FoundersInclude` with their Account's id (`User.id`). It takes effect at once. A Guest on the list gets it once they add an email.
- **Removing one:** deleting a row takes nothing back. To remove the Honour, set `takenBackAt` on their Founders row in `GivenBadge`. Once taken back, it's never given to them again, even if they still qualify.
- **Changing the cutoff** needs a new migration.

### The read-only login

**The decision:** your machine has a read-only production login instead of no production login at all.
- It lets you and agents check live data without being able to write: counts after a refresh, and the Tag collision report (`npx tsx scripts/tag-collisions/run.ts`), whose list stays off GitHub.
- `npm run db:migrate`'s guard uses it to recognise production. The guard refuses to run if `.env.local` points at production.
- It's written down here instead of in an ADR because it's easy to reverse.

**What it is:** the role `vector_readonly` on production. It has:
- `SELECT` on every table in `public`, and default privileges so tables that later migrations create are readable too;
- `statement_timeout` of 60 s;
- `default_transaction_read_only` on;
- 5 connections at most;
- `BYPASSRLS`, so it sees every row.

It has no `INSERT`, `UPDATE`, `DELETE` or `TRUNCATE` anywhere.

**To change it:**
- **The time limit:** in the production SQL editor, run `alter role vector_readonly set statement_timeout = '120s';`.
- **The password:** use psql's `\password vector_readonly` while connected as the owner, so the password isn't saved in the SQL editor's history. Then update `.env.prod-readonly` and your password manager.
- **Get rid of it:**
  1. Delete `.env.prod-readonly`.
  2. In the production SQL editor, run `drop owned by vector_readonly; drop role vector_readonly;`.
  3. Change `scripts/require-dev-database.mjs` to recognise production another way, for example from the project ref in a local file. Until then, `npm run db:migrate` refuses to run.

Never give it write access. If something needs to write to production, it belongs in a workflow.

## Changing the schema

Edit `prisma/schema.prisma`, then run:

```sh
npm run db:migrate -- --name <what_changed>
```

It refuses to run unless `.env.local` points at dev. Then it:
1. applies the migrations in the repo that dev doesn't have yet;
2. writes the SQL that takes dev to the schema into `prisma/migrations/<time>_<what_changed>/migration.sql`, enabling row level security on new tables;
3. applies it to dev, regenerates the Prisma client, and checks dev matches the schema.

It never resets the database. It stops, writing nothing, if the SQL would drop, rename or retype anything, make a column required, or add a required column without a default: migrations only add ([ADR 0002](adr/0002-migrations-only-add-so-a-rollback-is-code-only.md)). It warns about a new text column that `scripts/refresh-dev/check.sql` doesn't list, which CI would fail.

- **To read or edit the SQL first:** add `--create-only`. It writes the file without applying it. Run `npm run db:migrate` again to apply it.
- **Careful:** step 1 applies every migration file in the folder, including one written with `--create-only` and not finished yet. Delete it if you don't want it.
- **Before committing:** replace the file's second comment line with why the change is needed.

## Releasing

A release backs up production, applies the new migrations, then puts the new code live. Migrations come first because they only add: the code that's live keeps working with the new schema, while new code never runs against an old schema.

1. **On `feature/dev`:**
   - In `CHANGELOG.md`, rename `## [Unreleased]` to `## [X.Y.Z] - YYYY-MM-DD`, add a new empty `## [Unreleased]` above it, and update the compare links at the bottom.
   - Run `npm version X.Y.Z --no-git-tag-version`.
   - Commit `Release X.Y.Z: version bump and CHANGELOG`.
2. **Push `feature/dev` and wait for CI to pass:** `gh run watch`. `main` refuses commits that haven't passed.
3. **Check that commit on staging.** Vercel deploys it at the staging URL a minute or two after the push.
4. **Run Release DB on that commit.**
   - Go to **GitHub → Actions → Release DB → Run workflow**.
   - Set **Use workflow from** to `feature/dev`. Leave the one-time baseline box unticked.
   - Or from the CLI: `gh workflow run release-db.yml --ref feature/dev`, then `gh run watch`.
   - It backs up production (artifact `prod-backup-release-<timestamp>`), then applies the pending migrations. Wait for it to pass.
   - **If it fails, stop.** Don't push `main`.
     - If the backup failed, nothing was migrated.
     - If a migration failed, the live code is still the previous release, which works with whatever was added. Find the cause on dev before trying again. The run's backup is from just before.
5. **Put it live:**
   ```sh
   git checkout main && git merge --ff-only feature/dev && git push origin main && git checkout feature/dev
   ```
   Vercel deploys production.
6. **Tag and publish:**
   ```sh
   git tag -a vX.Y.Z -m "vX.Y.Z" main && git push origin vX.Y.Z
   gh release create vX.Y.Z --title vX.Y.Z --notes-file <that version's CHANGELOG section>
   ```
7. **Look at production** once Vercel has deployed it.

Version numbers: MAJOR for breaking changes, MINOR for new features (a normal update), PATCH for fixes only.

## A hotfix

An urgent fix to production that shouldn't wait for, or ship with, what's on `feature/dev`.

1. `git checkout -b hotfix/<name> main`. Make the fix. Add a new PATCH version section to `CHANGELOG.md`, bump the version with `npm version X.Y.Z --no-git-tag-version`, and commit.
2. Push the branch and wait for CI to pass.
3. Check it on that branch's Vercel Preview (dev database). The Preview's link is on the commit in GitHub, or in Vercel's Deployments list.
4. Run Release DB with **Use workflow from** set to `hotfix/<name>`.
5. `git checkout main && git merge --ff-only hotfix/<name> && git push origin main`.
6. Tag and publish, as in step 6 of a release.
7. Bring the fix into the next update: `git checkout feature/dev && git merge main && git push origin feature/dev`. Expect a conflict in `CHANGELOG.md`: keep both sections, with the hotfix's version below `[Unreleased]`.
8. Delete the branch: `git branch -d hotfix/<name> && git push origin --delete hotfix/<name>`.

## Going back

When a release breaks production and the version before it was fine.

1. **Switch production back.** Vercel → the project's overview → the **Production Deployment** tile → **Instant Rollback** → **Continue** → **Confirm Rollback**. Or go to **Deployments**, click the ⋮ next to a production deployment, and choose **Instant Rollback**.
   - It takes seconds.
   - The database isn't changed. The previous code works with the new schema, because migrations only add (ADR 0002).
   - Environment variables aren't rolled back either. If the release came with a variable change, change it back by hand.
2. **Fix it.** On `feature/dev`, `git revert` the bad commits or fix forward. Release it as a PATCH, following [Releasing](#releasing).
   - If `feature/dev` already has newer work you don't want to ship yet, use [a hotfix](#a-hotfix) from `main` instead.
   - The push to `main` builds a production deployment, but **it doesn't go live yet**.
3. **Turn automatic production deploys back on.** After a rollback, Vercel stops putting new pushes to `main` live.
   - Vercel → the project's overview → **Manage** on the Production Deployment tile → select the fixed release's deployment → **Confirm**.
   - This puts the fix live and turns automatic deploys back on.
   - Don't skip it: until you do, every release builds and nothing goes live.

**How far back:**
- The project is on Vercel's Hobby (free) plan, where Instant Rollback can only go back to the **immediately previous** production deployment.
- To go back further, revert in git and release.
- On Vercel Pro, any earlier production deployment that Vercel still keeps would be eligible.

## Restoring production from a backup

**For disasters only:** production's data is lost or corrupted, and can't be repaired row by row. **A restore loses everything recorded since the backup.** If only some rows are wrong, it's usually better to restore the backup somewhere else (a local Postgres, for example) and copy the right values back by hand.

This procedure hasn't been run against production. Its core, dropping `public` and loading a dump in one transaction, is what every Refresh dev run does to the dev database.

1. **Choose the backup.** Go to **GitHub → Actions → Nightly backup**, or a Release DB run, and take the last backup from before the damage.
2. **Keep what's there now.** Run **GitHub → Actions → Nightly backup → Run workflow**, so the damaged state is saved too.
3. **Note what will be lost.** With the read-only login, list the Matches recorded since the backup's timestamp, so they can be entered again. Tell the players.
4. **Download and decrypt the backup.** Follow steps 1–2 of [backups.md](backups.md#getting-a-backup-back). The file holds real people's data: keep it out of shared folders and out of the repo.
5. **Have psql 17 or newer.** Production runs Postgres 17. With Docker:
   ```sh
   docker run --rm -it -v "$PWD:/w" -w /w postgres:17 bash
   ```
6. **Enter the production owner connection string** (the session pooler string from your password manager) at a prompt, so it isn't saved in your shell history:
   ```sh
   read -rs TARGET_URL && export TARGET_URL
   ```
7. **Restore, in one transaction.** If any statement fails, nothing changes:
   ```sh
   psql "$TARGET_URL" -v ON_ERROR_STOP=1 --single-transaction \
     -c 'drop schema public cascade' \
     -f vector-prod.sql \
     -c 'grant usage on schema public to vector_readonly' \
     -c 'grant select on all tables in schema public to vector_readonly' \
     -c 'alter default privileges for role postgres in schema public grant select on tables to vector_readonly'
   ```
   The backup leaves out grants, so the last three lines give the read-only login its access back.
8. **Bring the schema up to date.** The backup has the migrations that were applied when it was taken. Run Release DB with **Use workflow from** set to `main`, to apply anything newer.
9. **Check.**
   - Sign in on production and look at the Leaderboard and recent Matches.
   - With the read-only login, compare the Match, Player and Account counts with the counts at backup time.
   - Ratings are part of the backup. The nightly Rating run recalculates them anyway.
10. **Delete the decrypted file**, and unset `TARGET_URL` or close the shell.

## Refreshing dev

Go to **GitHub → Actions → Refresh dev → Run workflow**, with **Use workflow from** set to `feature/dev`.
- It replaces dev with a fresh, scrubbed copy of production, then applies `feature/dev`'s pending migrations.
- It replaces your test data too.
- The scrub, its checks and what to do when you add a text column are in [refresh-dev.md](refresh-dev.md).

## Backups

Production is backed up every night at 04:00 UTC, and at the start of every Release DB and Refresh dev run. Backups are encrypted and kept for 90 days. See [backups.md](backups.md).

## CI and `main`

- **CI** (`.github/workflows/ci.yml`) runs on every push to every branch: lint, tests, a production build, and the migration check, which builds a throwaway database from the migrations and compares it with the Prisma schema. It never connects to dev or production. Write paths are tested with mocked Prisma.
- **The rule "Protect main"** (GitHub → Settings → Rules → Rulesets) makes `main` accept only commits whose `check` and `Migration check` jobs passed. It also refuses force-pushes and deletion.
  - Pull requests aren't required, so a release is a plain fast-forward.
  - A commit with exactly the same files as one that already passed is accepted too: GitHub reuses the earlier result.

## Free-plan limits

- **Vercel Hobby:** Instant Rollback goes back one production deployment only.
- **Supabase Free:**
  - Two active projects, both in use.
  - A project pauses after a week without activity. The nightly keep-alive queries both.
  - No backups or point-in-time recovery of its own. The GitHub backups are the only ones.
- **GitHub:**
  - Artifacts are kept 90 days at most.
  - Scheduled workflows are turned off after 60 days without a commit. GitHub emails you, and you can turn them back on from the Actions tab.
