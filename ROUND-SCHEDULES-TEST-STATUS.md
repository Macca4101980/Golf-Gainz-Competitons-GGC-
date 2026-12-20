# Individual round schedules, Eclectic and Results

Production baseline verified against golfgainzcomps.co.uk on 20 December 2026:
`0bb3eac49fa61720fba5b5e87860874069a6b482`.

## Behaviour

- Explicit opening/closing instants and editable names for league/tour/championship/OOM rounds, scheduled Eclectic days, team sessions, matchplay and inter-club stages. Same-day windows are supported.
- Scheduled Eclectic advances by calendar day, including missed days. Earlier unfinished scores are archived on next-day entry. Legacy sequential events retain their behaviour.
- Gross and nett Eclectic retain best gross holes, then apply the locked playing handicap for nett scoring. Gross does not deduct it.
- Standalone events and Eclectic appear in Results. Daily Eclectic scorecards obey results release settings.
- Future knockout fixtures inherit the saved stage window; group and knockout keys remain separate through qualification. Session publishing retains explicit times.
- Independent edits to different scheduled days merge. Same-field disagreements, changed structures and invalid combined windows remain conflicts.
- Administrators can review retained local and cloud copies and explicitly keep the saved cloud copy. Only the reviewed record is resolved; other conflicts remain held. The local version is retained in an audit entry. A cloud change or newer local edit during review prevents accepting a stale decision.
- Scorecards, course snapshots, handicaps and unrelated fields remain intact. Moving dates does not silently reopen a completed event. Player start/edit/submit actions check the playing window; ordinary organiser correction access is retained.

## Verification

- Complete suite: 794 passed, 5 skipped, 0 failed. Production Vite build, whitespace and production ancestry checks passed.
- Functional coverage includes seven league templates, explicit boundaries, invalid times, duplicate/overlapping days, names, missed Eclectic days, archive isolation, duplicate submissions, result selection, organiser permissions, stale edits, knockout advancement, World Cup qualification, Ryder/Presidents Cup publishing, inter-club propagation, gross/nett totals and plus handicaps.
- Authenticated isolated-site browser checks: five-day Eclectmas (21–25 December) created through the UI. Individual day names and sub-day closing times persisted after reopening.
- Authenticated gross scoring: two 18-hole cards of 72 and 73 ranked in that order, independently of PH 8 and PH 10. Both submitted successfully.
- Authenticated nett scoring: identical cards ranked as 63 nett (73 minus 10) then 64 nett (72 minus 8). Both submitted successfully.
- A fresh second application instance reopened both events in Results with identical totals and order. Nett daily scorecards also showed 63 and 64.
- Retained synthetic schedule and old scorecard conflicts reviewed through the UI; saved cloud values were kept. No cloud scores were overwritten. The active and fresh sessions returned to Cloud checked and synced.
- Two active sessions edited different days in the same Eclectmas schedule. Both the Day 2 name and Day 4 17:15 close survived together after a full reload, along with earlier 17:30 and 17:45 closes. No retained-conflict banner remained.
- One older verification tab hit a browser protocol timeout. A fresh tab completed the checks. A transient blank load recovered on reload. These were not treated as successful checks until the requested UI was visible.

## Limits

The authenticated browser sessions used one test account in two application instances, not two different user identities. Physical iPhone/Safari testing has not been performed. All scoring/database changes above were limited to synthetic records in the isolated test site; production data was not edited.
