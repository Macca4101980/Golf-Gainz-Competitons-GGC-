# Competition Builder release — 2 December 2026

Actual production baseline: c3f569ceca77ea1c6cb213b0ea5996c741de4261.

Includes the existing test builder, preserving verified-email linking, immediate Group membership, notifications and current live features.

Added multi-club seasons/cups with editable club squads, fixture venues, complete six-pair ties, aggregate holes-up, tables, byes and advancement. Added editable season weights/cuts/playoff fields, seeded season finales, correct team-entrant qualification, fixed season handicap snapshots and an independent season financial ledger with penny-conserving ties, partial payments and retained overpayments after corrections.

A service-only worker progresses builder competitions each minute without an organiser session. An atomic database transaction rejects stale snapshots and prevents worker writes to cards, golfer profiles, Group owners or historic handicaps. Corrections retain downstream rounds and require organiser review when a changed qualifier affects a started match.

Verification: full Node suite (466 passing), production build, SQL worker permissions/stale-snapshot/card-write denials, deployed synthetic 48-player cup advancement, and two separately authenticated test golfers saving/reopening simultaneous scores with permission boundaries. Model lifecycle covers groups, both 18-hole knockout legs and sudden death. Both actual live Winter League seasons retain identical team totals, positions, weekly scores, handicaps and cuts at a fixed comparison time.

This supersedes the specific gaps listed in the earlier test-only repair document. It does not claim a new physical-device push test or every possible real-world tournament combination.
