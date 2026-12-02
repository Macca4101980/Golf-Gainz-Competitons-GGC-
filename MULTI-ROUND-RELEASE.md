# Multi-round course selection release

Production baseline: `92175e4b86169a3fb922fb3a5982eaf14e0a0a4d`, verified against Vercel deployment `dpl_9KG1w8wRL8M4XPNYzP3JYjHccR49` and the golfgainzcomps.co.uk alias.
Recovery branch: `recovery/production-before-multi-round-2026-12-02`.

## Implementation

- Shared round course/tee editor for Tours, OOM variants, championships, Winter Leagues and other scheduled leagues. Defaults come from the selected template; 1–52 rounds are supported.
- Same-course setup stays compact. Turning it off exposes numbered rounds. Course changes clear tees; missing or invalid course cards block creation.
- Builder drafts survive back/forward navigation, rules dialogs, reopening and refresh. League records preserve the venue plan, and final setup retains a separate draft of edits.
- Each generated competition owns its complete course/tee snapshot. Saved snapshots can be consumed without a participant's course library. Existing snapshots are retained when editing unrelated settings.
- Ryder/Presidents Cup venues are attached to their actual sessions. Draft session edits and reordering retain venues; published sessions retain their locked snapshots.
- Matchplay and inter-club events keep fixture-based creation and venue management. They do not expose an arbitrary round-count control; bracket/fixture generation determines their schedule. Future knockout fixtures are configured when generated. Inter-club fixture events use their existing organiser screen, including session venues.
- Eclectic remains a same-course/tee competition. Mixed-venue Eclectic batches are rejected.
- New Winter League templates retain Individual Stableford, team Better Ball, 90% allowance, fixed team identities and locked starting indexes. Existing leagues are not migrated.
- Championships offer supported gross/nett stroke formats and initialise the corresponding aggregate scoring mode. Venue selections do not alter season scoring.
- Contextual/downloadable/printable builder rules include the round count and course/tee list. Saved league exports include course and tee details from the actual snapshots.

## Verification

- Full automated suite: **502 passed, 0 failed**, including 17 new tests.
- Production build: passed. Existing Vite bundle-size and dependency directive warnings remain.
- Production ancestry check and whitespace checks: passed.
- Engine tests cover same/different courses and tees, independent snapshots, missing libraries, invalid venues, adding/removing rounds, toggling, course handicap calculations, individual/pairs/team season standings, counting rounds, cut progression, session generation/reordering and record serialization.
- Existing regression suite includes Winter League scoring/cuts/results, matchplay/playoff progression, identities, ownership, roster permissions and field-level synchronization.
- Browser local test: completed a four-round Tour from builder through league, schedule and final competition creation. Yellow/White/Red/Yellow tees persisted through refresh.
- Browser local test: opening/closing contextual rules, navigating back/forward, checkbox toggling, adding/removing a round and invalid course/tee blocking passed.
- Mobile layout: reviewed at a 390px iframe viewport in Chrome; verified the relocated information button, separate Back button, dark venue cards and accessible checkbox layout. This is responsive layout verification, not physical iPhone/Safari testing.

## Release gate

Authenticated cloud verification passed on the isolated test project using the disposable GGC E2E Test group and the exact application source in commit 2b7683e24aa716c0ee029d09b419ba6c564ba448.

- Created a four-round Tour through the complete cloud flow: QA Par 72 / Green (72 / 113), Northampton / Green (68.7 / 125), Northampton Harlestone / White (71.4 / 133), Northampton Harlestone / Yellow (70.4 / 127).
- A second authenticated browser tab received all four competitions and their individual venues.
- Kept both tabs open, edited Round 1 from Session A and Round 2 from Session B, then saved both. Both edits and all course/tee selections survived full refresh in both sessions; cloud status returned to checked and synced.
- Reopened the saved multi-venue league in Results and confirmed its standings structure retained all eligible rounds.
- These checks exercised two application instances signed into the same test account, editing different competition records. They did not simulate two distinct users overwriting the same hole.
- This release-note update changes documentation only; the verified application code remains identical.

No production database writes or migrations were performed during development or cloud testing. Existing live records were not edited. Physical iPhone/Safari verification remains a limitation; responsive layout was checked in Chrome.
