# Production backups

How backups fit with the environments, releases and restoring production in a disaster: [environments.md](environments.md).

## What runs

The **Nightly backup** workflow (`.github/workflows/nightly-backup.yml`) runs every night at 04:00 UTC, an hour after the 03:00 Rating cron. It can also be started by hand from the Actions tab.

- **Backup:** a `pg_dump` of production's `public` schema, which holds all of the app's data. It is compressed, encrypted with the backup passphrase (AES-256), and uploaded as an artifact named `prod-backup-<reason>-<UTC timestamp>`. GitHub keeps it for 90 days.
- **Checks, on every backup:** the file is refused with a wrong passphrase, decrypts with the right one into a complete dump, and restores into a scratch Postgres with the same number of tables. If any check fails, nothing is uploaded and the run fails.
- **Keep-alive:** one `select 1` against both production and dev, so the Free plan doesn't pause either. It runs even if the backup fails.

The backup step is the shared action `.github/actions/backup-production`. Release DB and Refresh dev use it too, with the reasons `release` and `refresh-dev`. Refresh dev is described in [refresh-dev.md](refresh-dev.md).

A failed run sends GitHub's usual failure email: that's the alert. GitHub turns off scheduled workflows in a public repo after 60 days without a commit. If that happens, it emails you, and you can turn the workflow back on from the Actions tab.

## What the dump leaves out

Supabase's own schemas (`auth`, `storage`, `realtime`, `vault`) are left out, because the app doesn't use them. Owners and grants are left out too, so the dump restores into any Postgres of the same major version or newer.

## Getting a backup back

The repo is public, and any signed-in GitHub user can download its artifacts. Only the passphrase protects the data. It's in the password manager as **Vector backup passphrase**, and in the `BACKUP_PASSPHRASE` secret.

1. Find the run under **GitHub → Actions → Nightly backup** and download its artifact, or use the CLI:
   ```sh
   gh run download <run-id> -n prod-backup-nightly-<timestamp>
   ```
2. Decrypt it. gpg asks for the passphrase:
   ```sh
   gpg --decrypt vector-prod-<timestamp>.sql.gz.gpg | gunzip > vector-prod.sql
   ```
   The file holds real people's data. Keep it off shared folders and delete it when you're done.
3. Restore it into an empty database. The dump creates the `public` schema itself, so drop the existing one first. **This deletes everything in that database's `public` schema.** Check `TARGET_URL` before you run it:
   ```sh
   psql "$TARGET_URL" -v ON_ERROR_STOP=1 -c 'drop schema public cascade'
   psql "$TARGET_URL" -v ON_ERROR_STOP=1 -f vector-prod.sql
   ```
