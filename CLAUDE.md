# Vector by Vektra

## Branches and releases

v1.0.0 is in production. Every change from here on is work toward the next update.

### Branch roles

| Branch | Role |
|---|---|
| `main` | Production. Vercel deploys every push. Only receives fast-forward merges from `feature/dev` or a `hotfix/*` branch. Never commit to it directly. |
| `feature/dev` | The next update. All everyday work is committed here. |
| `hotfix/<name>` | An urgent production fix. Cut from `main`, not from `feature/dev`. |
| `parked/<name>` | Shelved work that is kept but not planned. Never merged as is. |
| `archive/<name>` (tag) | A retired branch kept as a tag, e.g. `archive/publish-vercel`. |

Merging to `main` is a release. Do it only when the user asks.

### Changelog

Add every user-visible change to the `## [Unreleased]` section of `CHANGELOG.md` in the same commit as the change.

### Releasing the next update

1. On `feature/dev`: rename `## [Unreleased]` to `## [X.Y.Z] - YYYY-MM-DD`, add a new empty `## [Unreleased]` above it, and update the compare links at the bottom of the file.
2. `npm version X.Y.Z --no-git-tag-version`, then commit `Release X.Y.Z: version bump and CHANGELOG`.
3. Push `feature/dev` and wait for its CI run to pass. Then fast-forward `main` to it and push `main`. A GitHub rule on `main` refuses commits whose `check` and `Migration check` jobs haven't passed, and refuses force-pushes and deletion.
4. Create an annotated tag `vX.Y.Z` on `main`, push it, then run `gh release create vX.Y.Z` with that version's changelog section as the notes.

Version numbers: MAJOR for breaking changes, MINOR for new features (a normal update), PATCH for fixes only (hotfixes).

### Hotfixes

1. `git checkout -b hotfix/<name> main`, fix it, and add the fix to the changelog under a new PATCH version.
2. Merge into `main`, tag and release as above.
3. Merge `main` back into `feature/dev`, so the fix isn't lost in the next update.
4. Delete the `hotfix/*` branch.

### Database

There is only one database, and it is production: local development, Vercel previews and production all share it. Never create, edit or delete data to test something, and never submit test matches. Verify write paths with mocked Jest tests. Manual checks in the app are view-only.

## Agent skills

### Issue tracker

Issues live in GitHub Issues for define-create/vector-by-vektra, managed with the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Default vocabulary: needs-triage, needs-info, ready-for-agent, ready-for-human, wontfix. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.
