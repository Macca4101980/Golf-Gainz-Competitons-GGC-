# Individual round schedules and Results

Production baseline verified against golfgainzcomps.co.uk on 20 December 2026:
`0bb3eac49fa61720fba5b5e87860874069a6b482`.

This branch is intended for the isolated test project only. Production has not been changed.

- League/tour/championship/OOM rounds accept explicit opening and closing times, including same-day windows. Existing schedule editing preserves exact saved closing times.
- Eclectic supports optional named calendar days with independent windows. Missed days do not shift a golfer's next round into the wrong date. Unsubmitted earlier-day scores are archived on next-day entry and remain part of the best-hole score. Legacy unscheduled Eclectic cards keep their existing sequential behaviour.
- Results now includes standalone events and Eclectic, with daily Eclectic scorecard details respecting existing release controls.
- Results contains a common schedule viewer/editor for ordinary rounds, leagues, team sessions, matchplay rounds and inter-club stages. Round names are editable, e.g. Day 1 — 21 December.
- Team-session publishing keeps explicit times. Future knockout fixtures inherit their stage schedule after advancement. World Cup group and knockout stages retain separate schedule keys through qualification.
- Schedule edits retain scorecards, course snapshots, handicaps, release settings and unrelated competition fields. Existing completed/cancelled/draft status is retained: moving dates does not silently reopen a completed competition.
- Player start/edit/submit handlers check the playing window. Existing organiser correction access remains for ordinary formats. Scheduled Eclectic entry is restricted to the currently open day to prevent cards being attributed to the wrong day.

## Verification

New functional tests cover time boundaries, invalid schedules, editable names, scheduled Eclectic submission/missed days/archiving, duplicate-day submission, result selection, seven league templates, permission/stale-editor checks, knockout advancement and Ryder/Presidents Cup publishing. The complete regression suite and Vite build are required before test deployment.

Authenticated cloud save/reopen and two-session checks remain required before any production release. A preview or successful build alone does not authorize promotion.
