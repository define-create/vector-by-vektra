# Changelog

All notable changes to Vector by Vektra are recorded here.
Versions follow [Semantic Versioning](https://semver.org/): MAJOR for breaking changes, MINOR for new features, PATCH for fixes.

## [Unreleased]

Work for the next update happens on `feature/dev` and is listed here until it ships.

## [1.0.2] - 2026-12-16

### Fixed
- Enter Match no longer picks a player for you when the name you typed is only part of theirs (typing "Al" no longer selects "Alice"). It still fills in a player automatically when exactly one has the name you typed, ignoring case and extra spaces; otherwise it asks whether you mean an existing player. ([#17](https://github.com/define-create/vector-by-vektra/issues/17))

## [1.0.1] - 2026-12-05

### Changed
- On-screen wording now matches the project glossary: "unclaimed player" instead of "shadow profile", "projection" instead of "prediction" (including shared links and the opt-out setting), and the admin "Tournament" screen is now "Events". ([#1](https://github.com/define-create/vector-by-vektra/issues/1))

## [1.0.0] - 2026-12-05

First production release. `main` is the production branch, deployed by Vercel.

### Match entry
- Enter Match screen with player selection, per-game scores, and a Submit button that appears once players and scores are filled in.
- Free-text mode for recording a result in one line.
- Recent-player chips, ordered by who you played with most recently (partner first), filling player slots in order.
- Event tags, with a default tag (`MM/DD · name`); a tag you enter carries over for the rest of the club day (New York time).
- Duplicate-match detection (warn, cancel or proceed) and match-entry abuse prevention with rate limiting.
- Banner for new players until they have entered 5 matches.

### Ratings and stats
- Rating engine with nightly batch recompute and incremental recompute after each match.
- New players (fewer than 10 matches) no longer drag down a partner's rating.
- Rating chart synced with rating history for any selected date.
- Matchups screen: head-to-head projection with confidence, volatility, momentum and expectation gap; low-confidence projections are labelled.
- Stats → Events tab with a podium and leaderboard per event; tied players share a podium step and show as T2, T3… in the table (head-to-head breaks ties first).

### Accounts and players
- Sign-up with email verification, password reset, and claiming an existing shadow profile (with its match history).
- Invite a player to claim their profile; share a matchup prediction.
- Projections opt-out.
- In-app feedback.

### Admin
- Tournament screen and event podiums for any tag.
- Edit and void matches.
- Link verified accounts to existing shadow profiles; merge players.

### App
- Three-tab navigation with a top bar, screen transitions, and fixes for mobile browser toolbars hiding on scroll.
- Faster screen loading and caching of event data.

[Unreleased]: https://github.com/define-create/vector-by-vektra/compare/v1.0.2...HEAD
[1.0.2]: https://github.com/define-create/vector-by-vektra/compare/v1.0.1...v1.0.2
[1.0.1]: https://github.com/define-create/vector-by-vektra/compare/v1.0.0...v1.0.1
[1.0.0]: https://github.com/define-create/vector-by-vektra/releases/tag/v1.0.0
