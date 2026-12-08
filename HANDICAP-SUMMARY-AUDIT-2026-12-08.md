# Handicap summary fix and related code review

Production baseline verified from the deployment serving golfgainzcomps.co.uk:
`8b623ea251788bf3262260746b3facca83629210`.

## Fixed: a missed round selected an old handicap

`HistoricalLeagueResults` selected the first team week without points. For
Fairway Robbery this was Week 3, so Darren's header showed +1 and Bryan's 5,
while their Week 7 playing handicaps were +4 and 2. The other 28 players'
header values happened to match Week 7 at the time checked.

The summary now selects one competition from the schedule for the whole league:
the latest non-draft, non-cancelled competition whose start has arrived. Before
the season it uses the first scheduled competition; after the season it retains
the last. It reads each player's existing weekly handicap by that competition's
ID and labels the week. Missing data displays a dash instead of presenting the
profile handicap index as a playing handicap. No score, handicap calculation,
save logic, league setting or database record is changed by this fix.

## Review coverage

- Private weekly results and scorecards: `winterLeagueCardHandicap`, `calcCard`
  and the score-entry `hcap` function select by competition ID. They do not use
  the broken summary selector.
- League engine and public leaderboard: reviewed `winterLeague`, `leagueDisplay`,
  `publicLeaderboard` and both packaged edge-function copies. The first-missing-
  week header selector occurred only in `src/main.jsx`.
- Matchplay/playoffs: reviewed `matchplayHandicapSettings`; league-start and
  competition-end snapshots/adjustments are explicit configuration paths.
- Roll-ups: `SwindleHandicaps` also selects the first unfinished event, but
  `swindleHistory` deliberately blocks later events until earlier cards and tie
  decisions are resolved, and `swindleStartError` enforces that ordering. This
  is not the same per-team missed-week bug. Archived results explicitly say
  that historical playing handicaps cannot be reconstructed from nine totals.
- Multi-round seasons and normal/team formats: reviewed snapshot and card
  handicap selection, including use of `??` to preserve scratch handicaps.

## Separate confirmed display finding: accumulated WL cut

In `leagueDisplayTable`, when any competition is provisional, `finalCut` is
replaced with the maximum single official weekly cut. The private table calls
this "WL cut" and the public payload also uses it. It can understate the
accumulated cut: on the captured live data Balls Deep shows 2.5 versus 4.0
accumulated, Fairway Robbery 3.0 versus 6.5, and Power Strangers 3.5 versus 6.5.
This is a display projection field; weekly `playerHandicaps`, `finalAdjustments`
and the scoring engine remain separate. This finding is not changed in the
summary release; fixing it requires defining whether that table label should
show the official cumulative cut or a provisional next-week indication and
updating the private/public projections together.

## Separate confirmed robustness gap: legacy course snapshots

The captured live competitions use `courseSnapshot.tees[]`. `competitionCourse`
only recognises the newer `courseSnapshot.tee` shape before falling back to
`state.courses`. The existing Northampton course resolves the current cards,
but the legacy snapshots are not self-contained in that path. This is not a
second instance of the header bug and is not changed in this release. A separate
compatibility fix should support both shapes and verify no-library and
mixed-tee cases before changing scoring dependencies.

## Validation before staging

- Eight new regression tests cover old missed weeks, all players sharing the
  current week, unplayed current weeks, provisional cuts staying in the next
  week, scheduled transitions, cancellations/drafts, pre/post-season selection,
  missing data, scratch/plus handicaps and absence of mutations.
- Full suite: 578 tests, 573 passed, 0 failed, 5 skipped (private workbook inputs
  not present). Production build passed.
- Read-only replay of captured live records: all 30 summaries select Week 7;
  Darren +4 and Bryan 2; calculating summaries leaves the league table intact.
- Production ancestry check passed. Authenticated candidate save/reopen and
  two-tab checks must still be completed before promotion.
