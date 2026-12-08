# Leaderboard scoring consistency repairs

Production baseline: `824a411af9e4a5337396e4ebc97431f11eb9788a`, verified from
the deployment serving golfgainzcomps.co.uk before changes and before staging.

## Changes

1. League handicap-cut labels retain the engine's accumulated cut instead of
   replacing it with the largest individual weekly cut. Provisional changes
   retain the existing provisional marker. This changes the label projection,
   not the weekly scoring, playing handicaps or counting rules.
2. `competitionCourse` recognises both `courseSnapshot.tee` and the legacy
   `courseSnapshot.tees[]`, including the card's selected tee. A card explicitly
   assigned another course does not accidentally use the competition's course
   snapshot. Snapshot data is cloned; later library edits cannot change it.
   Legacy records without a snapshot retain their existing library fallback.
3. The legacy group OOM par calculation now uses the shared course resolver.
   Own-ball team scoring also honours the saved handicap index/snapshot and
   the card's course/tee rather than falling back directly to a changed profile.
4. N/R treatment is centralised in `scoreCard`: a loss in Par/Bogey, the
   configured double-bogey-or-worse points in Modified Stableford, and the
   configured cap in Maximum Score. The scorecard footer no longer has a
   separate correction missing from leaderboard and season calculations.
5. Stroke-play pairs expose N/R when the team cannot return a valid score;
   valid Better Ball partner scores still count. Aggregate stroke holes require
   both partners' entries. The private/public boards show N/R and the legacy
   OOM cannot award that pair a place from a deceptively low score.
6. One shared read-only masking helper covers individual gross, completed
   Eclectic rounds and shared-ball team gross. Final Flag results are withheld
   during provisional display. The private shared-ball board previously used
   the unmasked competition object; public Eclectic scoring previously read
   unmasked completed rounds. Saved scorecards are never masked in place.
7. Package the same engine fixes for the public-leaderboard and automatic
   progression functions. The deployed public function matched the baseline;
   progression's scoring file lagged the already-shipped Medal display helpers.
   That older copy is brought into parity rather than introducing a divergent
   implementation.

## Validation

- 595 automated tests: 590 passed, zero failed, five skipped because private
  workbook inputs are unavailable. Seventeen new regression tests include a
  loop comparing legacy and modern snapshot public boards for every verified
  format and explicit app/public/progression parity cases.
- Production build and whitespace checks pass; production ancestry verified.
- Read-only replay of the captured live Winter League: all 30 golfers, 194
  cards and ten competitions produce an exactly equal `winterLeagueTable`
  result before/after, even with the course library removed after the fix.
  No live database records are edited by the repair work.
- Snapshot tests cover multiple tees, another explicit card course, library
  edits and absence, no mutation, and existing modern snapshots.
- N/R tests compare shared engine output, card footer, public ordering and
  results; the valid-partner Better Ball case is preserved.
- Release-window tests cover Eclectic archive holes, shared team cards,
  before/after release and final Flag results.
- Authenticated save/reopen and two-session browser checks have not been run;
  the earlier secure sign-in request was declined. Do not describe these
  automated and read-only checks as authenticated UI testing.

This is a targeted repair of reproduced discrepancies, not certification of
every possible competition configuration or rules interpretation. Authentication,
membership, record-saving and money configuration code are unchanged.
