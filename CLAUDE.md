# Vector by Vektra

## Branches and releases

Production runs the latest release. Every change is work toward the next update. Environments, credentials and every procedure below are written out in full in [docs/environments.md](docs/environments.md).

### Branch roles

| Branch | Role |
|---|---|
| `main` | Production. Vercel deploys every push. Only receives fast-forward merges from `feature/dev` or a `hotfix/*` branch. Never commit to it directly. A GitHub rule refuses commits whose `check` and `Migration check` jobs haven't passed, and refuses force-pushes and deletion. |
| `feature/dev` | The next update. All everyday work is committed here. Vercel deploys every push to staging, the public test site. |
| `hotfix/<name>` | An urgent production fix. Cut from `main`, not from `feature/dev`. |
| `parked/<name>` | Shelved work that is kept but not planned. Never merged as is. |
| `archive/<name>` (tag) | A retired branch kept as a tag, e.g. `archive/publish-vercel`. |

Merging to `main` is a release. Do it only when the user asks.

### Changelog

Add every user-visible change to the `## [Unreleased]` section of `CHANGELOG.md` in the same commit as the change.

### Releasing the next update

Follow [Releasing](docs/environments.md#releasing) step by step. The order matters:

1. On `feature/dev`: date the CHANGELOG section, run `npm version X.Y.Z --no-git-tag-version`, and commit `Release X.Y.Z: version bump and CHANGELOG`.
2. Push `feature/dev` and wait for CI to pass.
3. The user checks that commit on staging.
4. Run the Release DB workflow on that commit (`gh workflow run release-db.yml --ref feature/dev`) and wait for it to pass. It backs up production, then applies the pending migrations. If it fails, stop: don't push `main`.
5. Fast-forward `main` to `feature/dev` and push it.
6. Create and push the annotated tag `vX.Y.Z`, then `gh release create vX.Y.Z` with that version's changelog section as the notes.

Version numbers: MAJOR for breaking changes, MINOR for new features (a normal update), PATCH for fixes only (hotfixes).

### Hotfixes and going back

- **A hotfix** follows the same steps from a `hotfix/<name>` branch cut from `main`, with Release DB run on that branch. Then merge `main` back into `feature/dev` and delete the branch. See [A hotfix](docs/environments.md#a-hotfix).
- **Going back** is Vercel's Instant Rollback, with no database change. Then a PATCH release with the fix, then Vercel's **Manage** button to turn automatic production deploys back on. See [Going back](docs/environments.md#going-back).

### Database

There are two databases: **dev** and **production**.

- **Dev** is used by `.env.local` and by every Vercel Preview, staging included. It's a scrubbed copy of production. Test data is allowed there: record Matches, create Players and try write flows end to end. A Refresh dev run replaces everything in it.
- **Production** is changed only by its real users, by the GitHub workflows (Release DB for its schema), and by the user in the Supabase dashboard. Never write to it from this machine, for a test or for anything else. No file here has a production login that can write.
- **Read-only checks of live data** use `.env.prod-readonly` (`READONLY_DATABASE_URL`, the `vector_readonly` login), loaded explicitly by the script that needs it. Nothing loads it by default. Production data stays off GitHub: the repo is public.
- **Never point the Prisma CLI at another database through environment variables.** It reads `.env.local`, which is dev.
- **Schema changes are Prisma migrations only**, made with `npm run db:migrate` against dev. They only add (ADR 0002): no drops or renames of anything deployed code uses, and new columns are nullable or have a default. A new text column must be added to the coverage list in `scripts/refresh-dev/check.sql`, or CI fails.
- **Write paths are still verified with mocked Jest tests**, which run in CI. CI never connects to dev or production.

## Design

Every screen follows [docs/design.md](docs/design.md): its colours, type, buttons, header, tab bar and icons. A new style, or a change to one there, is a proposal: mock it up for the owner before building it.

## Agent skills

### Issue tracker

Issues live in GitHub Issues for define-create/vector-by-vektra, managed with the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Default vocabulary: needs-triage, needs-info, ready-for-agent, ready-for-human, wontfix. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.
