# Competition roster review — 2 December 2026

Production baseline: 922787c5b2850b4ab763a8e57b43052bd7975c62.

One authoring policy now resolves the eligible roster and assignment source across individual competitions, pairs, larger teams, league rounds, batch creation, knockout fixtures and team events.

- Flexible competitions select from eligible group members, including temporary golfers. Saving enters the selected golfers and assigned pairs/teams.
- League teams, batch pairs and configured larger teams override local draft assignments. Their round pairing controls are replaced by a read-only summary. Teams are managed at the league source.
- Fixtures preserve assigned entrants and pairs. Qualified rounds cannot regain eliminated golfers or teams. Unavailable league metadata fails closed.
- New rounds and batch weeks use the same resolved team definitions. Preset handoffs cannot be overwritten by an unrelated local competition draft.
- Starting a round preserves preset pair IDs/names. Larger preset teams first open the start workflow instead of being mistaken for already-started cards. Members use their assigned team; restarting retains that assignment while clearing the restarted round's scores.
- Started rounds retain their saved teams, entries and score-bearing group state. Winter League solo cards and golfers playing with members of other teams remain valid; their league scoring teams are preserved.
- Temporary golfers are added via the authoritative group-membership RPC. Removing one from a competition draft no longer deletes the golfer or cards belonging to other competitions. Personal signup links are prepared server-side before sharing.
- Matchplay source leagues override builder team drafts when explicitly selected. Independent builder competitions do not silently inherit another league's teams. Cross-course creation already scopes roster searches to the selected group and clears slots on group changes.

Validation: full automated suite and production build. Authenticated isolated-project checks saved and reopened individual, paired, larger-team, fixed-league and qualified fields through two separate accounts. A member started/scored their preset team and was refused an edit to the other team. A temporary golfer was linked through the actual membership RPC without changing the owner. Scoring engines, handicap calculations, Winter League source data and finance calculations are unchanged.
