# Swindle / Roll-up

Adds an individual Swindle category to the competition builder, backed by a normal season and self-contained event course snapshots. Defaults follow the supplied rules with the owner's confirmed decisions: one prize and its associated cut per golfer, a maximum two-shot recovery for the lowest scorer, countback, pass-down prizes, front before back.

Each event has attendance and guest flags, a locked playing-group draw and captain, tee bookings, nearest-pin records and explicit adjudication for identical countback. Saved Playing Handicap values preserve historical cards. Starting a later event waits for earlier results to be final. Guest deductions do not accumulate. The three independent best-X tables retain played zero and track celebration eligibility, including an explicit captain concession.

Swindle fees and prize rules are inherited from its own settings, and generic team and prize controls are hidden. The financial projection separates charges, accrued funds, receipts, payments and tagged expenses; payment history survives result correction. Actual transfers are never initiated by GGC.

## Verification

- Complete Node suite passed: 518 tests with the private workbook supplied. Production build passed for the unchanged application code.
- Original spreadsheet values remain outside the repository. To rerun private verification, supply extracted JSON to `node scripts/verify-swindle-workbook.mjs PATH` or `SWINDLE_WORKBOOK_FIXTURE=PATH npm test`. The reusable adapter compares raw nines, totals, best-eight scores and blob totals to cached workbook values without running macros. The private checks reconcile the recorded fund arithmetic independently.
- Authenticated isolated-site builder created a six-player, two-event test season. Draw and captain assignments persisted. Three independent hole scores survived a full reload. Two authenticated tabs edited different event fields; both values were confirmed in the cloud records. This was one signed-in account in two tabs, not two distinct golfer accounts.
- Backend copies include the same engines. Deploy the matching public-leaderboard and progression functions alongside any production release.
- Private verification now replays all recorded events, compares every intermediate front/back/overall table against independent sums, and reconciles weekly and season fund arithmetic. A second full-season model uses complete recorded nine totals with explicitly synthetic hole layouts and organiser decisions to exercise cards, prizes, cumulative handicaps, guest visits, save/reopen, funds, payments and correction retention. Incomplete source rows are omitted only from that synthetic simulation and reported; no historical hole scores, countback or handicaps are claimed to have been recovered.
- No production data or production deployment was changed. A new distinct-account permissions check and full-season browser completion remain separate release validation tasks; the complete automated season model has passed.

To extract the original workbook privately: `python scripts/extract-swindle-workbook.py INPUT.xlsm OUTSIDE_REPO.json`. The extractor refuses to save source data inside the public repository.

Historical seasons are stored as explicit imported nine totals and cash-won records. They never manufacture scorecards or apply current-season handicap/fee rules. The archive retains original overall values alongside the display derived from complete nines, marks missing source data, shows fund arithmetic, and distinguishes recorded winnings from confirmed payments. Results and weekly/season share payloads contain scores only. Winnings, fines, fund balances and import-accounting notes are confined to Money; the existing identity controls still apply to shared scores. Historical seasons are excluded from automatic progression and normal league editing. Private import fixtures remain outside this repository.

Mobile results use explicit Overall / Front 9 / Back 9 tabs. Counting scores are visible beneath each golfer in smaller text, without player accordions. Weekly headers use short week/date labels and score rows have dedicated responsive columns.
