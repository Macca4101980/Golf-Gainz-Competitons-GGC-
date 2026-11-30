# Isolated Competition Builder repair — 30 November 2026

Production baseline: `03a1d5d8124b9b8fe0e85c7482b2a61909dba4e3`.
Previous test deployment: `b9ea6fd7cdf9d3c0abeb91dd2c0a3bf352a83ff8`.
Target: `ggc-isolated-test`, Supabase `omgnfrybqiqgxnpwgfol` only.
The production site and production database are not changed by this work.

## Carried forward from live

- Round-start alerts (admin/everyone), personal notification dismissal and launcher-badge clearing.
- Explicit merged-golfer scorecard compatibility and protection against restoring archived cards from device cache.
- Current production source merged with the existing test builder, preserving both histories and builder-only work.
- Test notification database functions and push worker updated. Test uses independent push keys and its scheduler calls the test project only. No production user/account merge data migration was copied to test.

## Repairs with automated regression evidence

- Results routes builder seasons to their actual season standings rather than the Winter League engine.
- Complete, submitted eligible cards only; Medal N/R and incomplete cards cannot win or qualify. Duplicate cards contribute once, independent of input ordering.
- Small fields earn position points; equal scores share occupied awards and positions.
- Pairs and group seasons rank team results; individual team awards respect split/every-golfer settings.
- Best-X, gross/nett/Stableford/position settings and event weighting drive the standings. Finale weighting follows the schedule, not completion order.
- Cuts use only the prerequisite rounds, require those rounds to finish, exclude missing-round entrants, propagate to remaining unstarted rounds and protect started rounds.
- Competition handoff retains builder pairings and playing groups. Generic seasons use format-specific allowances and do not silently inherit Winter League's 90%.
- Singles match orientation follows fixture entrants rather than card array order; handicap allowance is applied once to Course Handicap differences.
- Foursomes retains unrounded side allowances and rounds the match difference once.
- A simulated Ryder Cup covers draft creation, session publication, all Four-Ball/Foursomes/Singles scores, saved-state reopening, reversed card order and result correction.
- Public leaderboard package uses the same corrected season calculation modules.

## Still requires verification / remains open

- Real two-account browser/device lifecycle: create each advertised template, save/reopen, simultaneous independent scoring, corrections and permission boundaries.
- Device push delivery and Home Screen badge behaviour require an actual opted-in device. Test currently has no subscriptions.
- Full inter-club season and two-leg knockout lifecycle must be checked on the deployed candidate; model tests alone are not release sign-off.
- Generic-season prize-money reconciliation still needs a separate audit; existing financial screens have Winter League assumptions. Do not release the builder for money competitions on this evidence alone.
- Wider nine-hole/shared-ball handicap coverage and the remaining historical master-audit items are not automatically marked complete by this repair.

Builder remains test-only until those release checks are completed.
