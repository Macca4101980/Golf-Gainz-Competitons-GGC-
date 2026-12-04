# Competition creation route audit

Reviewed 4 December 2026 against the commit actually serving production: `2b688098fb1dd4fc9d081b8868b76d158d9756f7`, deployment `dpl_G7Fy8WaeU6bd8iv1PpaR58xThHY7`. Main's merge commit `ff59c8e8f197b932e67bfd0e87012d928c0e2aa5` has the same source tree. This is an audit, with no application or production-data changes.

## Finding

The guided builder is currently more than a questionnaire which fills in an advanced form. It routes into five different creation families and sometimes provides the only way to create the record shape that enables a feature. Custom (Advanced) exposes three older creation routes, which do not cover those five families equally.

The desired contract is: both routes edit the same supported configuration, use the same validation and creation functions, and produce the same scoring, standings, money, fixtures and progression. A template may supply defaults and descriptions; its identity must not be the permission to use a capability. Incompatible combinations should still be rejected by shared validation.

## Coverage of all 20 current templates

| Guided template | Current Advanced route | Parity finding |
| --- | --- | --- |
| Traditional Golf Day | Custom Competition / Match | Shared `CompModal` and scoring foundation; guided route supplies roster, pairing and format defaults. Advanced has additional individual scoring formats too. |
| Single Matchplay Match | Custom match, or Matchplay League / Knockout | Direct hole scoring is reachable. The guided series route also supplies series metadata and a course snapshot. |
| Traditional Club Championship | Create League | Missing manual season-mode selection, cumulative gross/net choices in the League editor, qualification editor and automatic season progression configuration. |
| Golf Tour | Create League | Courses and round scheduling are shared; manual creation does not create `seasonRules`, so season controls/automation differ. |
| Pairs Winter League | Create League | Legacy League tools support teams and Winter League behaviour. Guided creation additionally preselects teams, allowance and cut defaults; defaults are not one shared configuration. |
| Traditional Order of Merit | Create League | Basic OOM/counting controls exist; modern season results and qualification controls depend on `seasonRules`. |
| Weighted Order of Merit | Create League | Event weights/final multiplier editor is only rendered for season records. No manual switch enables that record type. |
| Order of Merit with Playoffs | Create League | Progressive field cuts and automatic season finale setup depend on season records and builder-gated progression. |
| Major Championship with Cut (`the-open`) | Create League | Gross/net aggregation and cut settings cannot be recreated fully through the manual League setup. |
| Round-Robin Matchplay League | Matchplay League / Knockout | Core structure, points and fixture controls are shared; guided course snapshot and automatic worker eligibility differ. |
| Straight Knockout Matchplay | Matchplay League / Knockout | Shared bracket model, but guided creation supplies course/format metadata and automatic worker eligibility. |
| Group Stage + Knockout Matchplay | Matchplay League / Knockout | Core structure exists manually; same metadata/progression differences apply. |
| Two-Legged Pairs Matchplay (`champions-league`) | Matchplay League / Knockout | Double round robin is selectable manually, but two-leg knockout creation and some result synchronisation are tied to this template ID. |
| Ryder / Solheim Cup | No equivalent custom entry | Builder calls `createTeamEvent` to create a parent event, sessions and child matches. A normal match or League is not equivalent. |
| Presidents Cup | No equivalent custom entry | Same parent/session/fixture gap; template selects a four-session plan. |
| County Handicap League fixture | No equivalent custom entry | Builder supplies a two-side Four-Ball event with aggregate-holes-up scoring. |
| Hollingsworth Trophy fixture | No equivalent custom entry | Builder supplies a Foursomes team event with its own session/side rules. |
| Inter-Club Four-Ball Season | No equivalent custom entry | Builder creates an inter-club series, club squads, fixture-level team events and child matches. |
| Inter-Club Four-Ball Knockout | No equivalent custom entry | Same parent/child structure plus knockout advancement and tied-fixture playoff handling. |
| Roll-up | No equivalent custom League mode | Roll-up cuts, category standings, draws and finance are enabled by the retained `swindle-rollup` ID; manual Create League cannot select them. |

## Concrete causes and consequences

1. **Different creation dispatch.** `src/main.jsx:485` (`useBuilderTemplate`) selects ordinary competition, league, matchplay, team-event or inter-club creation. The Advanced dialog at `src/main.jsx:577` only exposes ordinary competition, legacy League and matchplay. Adding more scoring formats to `CompModal` would not supply the missing parent structures.

2. **Manual League creation lacks structure/rules controls.** `src/main.jsx:590` seeds a manual draft with only creation state, name, target and dates. `src/CompetitionGroups.jsx:202` derives `seasonRules`, Roll-up configuration, fixed teams and handicap settings from the builder template. The manual creation dialog supplies only a name, round quantity and venues. The later individual competition editor cannot recreate those parent fields.

3. **Template identity changes available controls.** `src/CompetitionGroups.jsx:308–325` gates gross/net cumulative scoring, qualification and weights on `league.seasonRules`, and Roll-up controls on `isSwindle`. `src/swindleRules.js` defines that predicate using a specific template ID. Thus this is an actual access/configuration gap, not just different initial values.

4. **Manual defaults retain legacy Winter League assumptions.** Runtime inspection of `leagueHandicapSettings({format:'stableford'})` returns team mode and 90% allowance, with a 0.5 performance-cut coefficient. Adding Golf Tour season rules returns fixed mode and 95%. This does not mean every individual manual League immediately cuts players: the effect depends on its teams/cards and selected settings. It does demonstrate that apparently similar setup routes start with materially different rule models. Legacy Money defaults also differ from the modern season ledger (`src/main.jsx:3148`). New generic setup must choose defaults explicitly rather than changing old-record fallbacks.

5. **Progression is partly builder-gated.** `src/competitionProgression.js:11` selects season records using both `seasonRules` and `builderTemplateId`; its matchplay loop also requires `builderTemplateId`. Guided matchplay creation supplies the course snapshot and event format from `builderSetup`/`builderTemplate`; manual creation leaves them null (`src/MatchplaySeries.jsx:211–221`). Existing manual UI has its own fixture/progression actions, so this is not a claim that manual matchplay never works. It means automatic behaviour is not equivalent.

6. **Named templates still select rules in engines.** Two-leg knockout creation is based on `champions-league`, team session plans/result modes are chosen in `src/teamEvent.js:24`, and inter-club structure is selected in `src/interClubCompetition.js:12`. The database draw trigger also recognises the Roll-up template ID. A UI-only rename or dropdown would leave these dependencies behind.

## Implementation required

1. Define a shared configuration with explicit structure, competitive unit, scoring, rounds/venues, teams/sessions, aggregation, qualification, handicap policy, prizes/funds and draw policy. Distinguish fixed competitive teams from playing groups. Keep origin/template identity as provenance.
2. Give Custom (Advanced) direct access to all supported structures and their applicable controls. It can use one setup screen with sections which change with the selected structure. Guided questions populate that same configuration, and both routes finish with the same review screen.
3. Extract the current React-local League creation into shared creation/validation functions. Reuse the existing scoring, season, matchplay, team-event and inter-club engines rather than replace them. The common configuration dispatches to the appropriate engine.
4. Replace route/template gates with explicit supported capabilities, including the background worker, public leaderboard packages, finance selection and draw validation. Validations must reject unsupported scoring/structure combinations through either route.
5. Preserve existing production records. Resolve their old IDs/record shapes into equivalent capabilities without mass rewriting cards, handicaps, payouts, owners or group memberships. Restrict structural edits after scoring starts using the existing safeguards.
6. Add parity tests for every current template: construct equivalent guided and manual configurations, compare the saved rules and generated record graph, and compare scored results, handicaps, money and progression. Include odd entrants/byes, multiple venues, solo Winter League cards, two-leg ties, Roll-up prize pass-down and cuts without cash prizes. Run authenticated save/reopen and two-session checks on the shared setup before release.

## Verification and limits

- Catalogued all 20 templates: 8 league, 5 matchplay, 4 team-event, 2 inter-club and 1 ordinary competition.
- Traced their dispatch, saved fields, editor gates, downstream scoring/results, finance and progression, including packaged backend implications.
- Opened Custom (Advanced) → Create League in the signed-in isolated app running the same source. Confirmed that its dialog has no structure or season-rule selection; no League was saved during this audit.
- Executed the handicap-default comparison above and 54 existing builder, season, team-event, matchplay-model and lifecycle tests; all passed. Those tests verify current engine behaviour, not parity between routes.
- Did not replay 20 complete competitions in two browsers. The missing routes and gates are confirmed in source and relevant UI; the exact repair still needs implementation and parity verification.
