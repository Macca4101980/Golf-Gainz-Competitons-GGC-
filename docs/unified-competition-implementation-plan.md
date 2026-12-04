# Shared competition configuration: implementation plan

Status: prepared, not authorised to implement. Planning date: 4 December 2026.

Production was rechecked while preparing this plan: commit `2b688098fb1dd4fc9d081b8868b76d158d9756f7`, deployment `dpl_G7Fy8WaeU6bd8iv1PpaR58xThHY7`. This document extends [the creation-route audit](creation-route-audit-2026-12-04.md). Neither application code nor production records were changed for this plan. Recheck the serving commit and reconcile intervening fixes when implementation is authorised.

## 1. Product contract and scope

All creation and management entry points use the same supported configuration, dependency rules, validation and engine dispatch. Guided questions and templates initialise that configuration; Advanced edits it directly. Equivalent effective settings produce equivalent competitions, standings, handicaps, prizes and progression regardless of route. Templates remain useful named presets, including Winter League and Roll-up; their IDs cease to unlock new configuration capabilities.

The scope includes Create Competition / Match, Custom (Advanced), Create League, the guided Competition Builder, linked-round setup, Manage Competition, Settings → Leagues, matchplay creation/management, team-event session management, inter-club setup, setup summaries and contextual information. Parent-owned choices must remain inherited in nested editors.

The target is parity for every currently supported format and all 20 templates. It is not permission to combine every option arbitrarily or invent new scoring formats. Use shared validation to disable an unsupported combination with an explanation. Existing one-off formats exposed only in Advanced remain available.

## 2. Architecture decisions

| Component | Planned responsibility |
| --- | --- |
| `competitionConfiguration.js` (new) | Pure normalisation of creation/edit drafts, versioning, effective defaults and conversion from persisted records. No React or network dependency. |
| `competitionCapabilities.js` (new) | Derive visible, available, inherited and locked settings from effective configuration and lifecycle. Each unavailable setting has a reason. Capabilities are computed, not trusted client permission flags. |
| `competitionConfigurationValidation.js` (new) | Validate the whole configuration and report field errors; calculate the impact of changing upstream choices. Run on save as well as in the UI. |
| `competitionCreation.js` (new) | Compile an approved configuration into the appropriate existing parent/child record graph and a save plan, using existing engine factories. |
| `CompetitionConfigurationFields.jsx` (new, split into sections as needed) | Shared controls for applicable options. Guided, Advanced and management shells select presentation, not different rules. Reuse existing rules/roster/course sections where practical. |
| `competitionBuilder.js` | Keep template catalogue, discovery/questions and preset defaults. Template application produces an ordinary shared draft. |
| Existing scoring engines | Continue calculating scores. Supply the correct existing format, teams, snapshots and rules. No general scoring-formula rewrite is planned. |

The shared draft is a logical model, not a second independently saved copy of all settings. Compile into the existing fields read by the engines and save those fields through the versioned record store. Add explicit persisted policy fields only where current fields cannot express an existing feature. Record a configuration version and optional preset provenance for new configurations. Do not maintain competing canonical and legacy rule blobs.

An ordinary event, season, matchplay series, team event and inter-club series remain distinct engine structures. One configuration process dispatches to them; it does not flatten them into one oversized scorecard record.

## 3. Configuration domains and ownership

| Domain | Contents and owner |
| --- | --- |
| Identity/access | Name, group, owner/admin authorisation; group membership remains authoritative. |
| Structure | Single event, multi-event season, round robin, knockout, groups then knockout, two-side sessions, inter-club season/cup. Owned by parent when one exists. |
| Competitive units | Individuals, fixed pairs, teams, sides, club squads. Separate these from tee-time/playing groups and preserve drawn order. |
| Scoring | Current supported format, holes/route, allowances and result mode; derived restrictions for singles/shared-ball/team formats. |
| Schedule/venues | Round/session count, course/tee snapshots, dates, duration and valid 9/18-hole support. Each generated round carries its own snapshot. |
| Standings/qualification | Aggregate strokes/points, position points, counting rounds, weights, field cuts, playoffs, seeding and tie rules. |
| Handicaps | Starting/current HI, allowance, existing league performance adjustments, Roll-up category cuts/recoveries, overlap and carry-forward policy. |
| Money | Existing ledger type, entry/contribution rules, prizes, categories, pass-down, funds, 2s, paid/owed records and financial snapshots. |
| Visibility | Live leaderboard switch, public sharing/privacy, provisional period and full-score release; display policy does not erase underlying scores. |
| Lifecycle | Draft/generated/published/started/completed state; edit eligibility, affected children, expected versions and audit details. |

Parent-owned scoring, competitive teams and qualification are shown as inherited in child management. A child editor cannot silently override them. Course/schedule and other permitted round overrides are explicit. Changing a label or template name never changes a competition's effective rules.

## 4. Dependency and change-impact rules

| Upstream choice/change | Required downstream behaviour |
| --- | --- |
| Individual → pairs/team | Show relevant competitive roster controls; validate team sizes/duplicates and select supported formats. Do not silently assign teams. |
| Team format → individual | Remove inactive pair/team scoring settings from the effective save. Preserve unrelated playing-group arrangements only if valid; no leftover team totals. |
| Existing fixed league teams | Inherit them and remove incompatible re-pair/random competitive-team choices. Playing-group draws remain a separate concept. |
| One event → several rounds | Show scheduling, per-round venues and applicable overall scoring/counting controls. Going back must resolve extra draft rounds explicitly. |
| Stroke/Stableford → matchplay | Show fixtures, legs, W/D/L or knockout/tie controls as applicable; remove irrelevant cumulative Stableford summaries. Do not promise a two-leg/shared-ball combination the engine does not support. |
| Prize category off | Disable its cash allocation; keep an independent category handicap cut if selected. Prize-winner cuts only follow enabled categories. |
| Provisional visibility off | Hide provisional summaries/options; no phantom provisional totals at the scorecard bottom. |
| Change course/tee/holes | Rebuild the affected draft snapshot and revalidate route/handicap inputs. Never replace a played round's saved snapshot through this setup flow. |
| Change season structure/field cut | Preview affected unstarted children; block changes that invalidate already-started rounds or settled progression. |
| Change handicap policy | Show applicability and consequences. New setup is editable; existing started-season rules retain their current locks/controlled correction path. |
| Change financial defaults | Apply only using the existing future-event/snapshot rules; no rewriting historical paid records or archived winnings. |
| Change structure with incompatible saved draft values | Return a change-impact summary. Clear harmless inactive defaults automatically; require explicit resolution before discarding entered teams, rounds, lineups or monetary rules. |

Use explicit operations such as `setStructure`/`setFormat` which return the next valid draft, fields removed and unresolved issues. Hiding a field alone is not sufficient. The final save validates again and excludes inapplicable rules. Reopening must show the same effective choices.

## 5. Existing code changes by area

| Files/area | Planned change |
| --- | --- |
| `src/main.jsx` | Replace the separate `useBuilderTemplate` dispatch and Advanced/League draft seeds with shared draft/creation calls. Adapt `CompModal`, nested edit routes and `SettingsHub` to shared policy. Keep authentication, invites and score entry intact. |
| `src/CompetitionBuilder.jsx`, `src/competitionBuilder.js` | Convert question answers and all 20 templates to shared configuration. Same review/validation as Advanced; switching between guided and direct views preserves the draft. |
| `src/CompetitionGroups.jsx` | Extract React-local `createLeague`; expose every valid season/structure choice manually; replace `seasonRules`/template-only UI gates with effective capabilities. Keep existing membership, schedule and team editing protections. |
| `src/competitionRoster.js`, `src/CompetitionRosterEditor.jsx` | Reuse current authoritative eligibility and fixed-team policy; extend only to consume explicit unit/structure policies. Prevent template changes from bypassing started-round locks. |
| `src/MatchplaySeries.jsx`, `src/matchplaySeriesModel.js`, `src/matchplayCompetition.js` | Make format, course snapshot, legs and result synchronisation explicit settings. Remove Champions-League-only capability switches after equivalent tests pass. Preserve existing records' interpretation and forecasted playoff rules. |
| `src/teamEvent.js`, `src/TeamEventManager.jsx`, `src/interClubCompetition.js`, `src/InterClubRosterEditor.jsx` | Expose direct creation of the existing event/series structures. Presets become explicit sessions, result mode, squad rules and fixtures. Reuse lineup locking, publication and venue editing. |
| `src/seasonCompetition.js`, `src/SeasonRulesEditor.jsx` | Shared season aggregation/qualification defaults and validation, available through manual creation. Preserve cancelled-round, complete-card and result-release rules. |
| `src/swindleRules.js`, `src/swindle.js`, `src/SwindleManager.jsx`, `src/SwindleRulesFields.jsx` | Resolve an explicit Roll-up policy for new configurations; retain legacy template recognition. Same cuts/prizes/draws are reachable from Advanced and guided setup. |
| `src/winterLeague.js` | Keep calculations and existing default interpretation. Select Winter League behaviour explicitly for new setup rather than using it as a generic fallback. No changes to the live season's cuts or solo-card Better Ball rule. |
| `src/leagueDisplay.js`, `src/SeasonResults.jsx`, `src/main.jsx` results/scorecard summaries | Choose projection and units from effective rules. Verify relevant individual/team totals, provisional displays, badges and accordions across creation routes. |
| `src/seasonMoney.js`, `src/leagueMoneyLedger.js`, `src/swindleFinance.js`, financial managers/My Money | Resolve existing ledger policy consistently. Do not merge ledgers, rename transaction keys or recalculate past payment allocations as part of configuration unification. |
| `src/competitionProgression.js`, `supabase/functions/ggc-competition-progress/index.ts` | New records enter the correct worker through explicit structure/policy, not creator route. Preserve old eligibility until legacy replay proves equivalence; no newly enrolling active legacy seasons by accident. |
| `src/publicLeaderboard.js`, setup summaries/contextual rules panels | Read the same effective configuration, units and release rules; no template-specific alternative interpretation. Update descriptions to the choices actually saved. |
| `src/recordModel.js`, `src/recordSaveCoordinator.js`, `src/recordStore.js`, `src/editProtection.js` | Keep field-level, expected-version saves and protected edits. Group related configuration changes coherently; unrelated schedule/score/ledger edits must merge. Avoid whole-state overwrites or conflict loss. |
| Backend migrations | Review/extend the Roll-up draw predicate and service-only progression validation for explicit policies. Keep admin, group, roster, owner, scoring-lock and scheduler-secret checks. Never authorise a write from a client-supplied capability boolean. |
| Packaging scripts and both Edge packages | Package every new shared resolver dependency in public leaderboard and progression functions. Verify byte/source parity and execute backend tests before coordinated release. |

## 6. Compatibility and save strategy

- New setup uses explicit settings and versioned creation. Old records use a read adapter which preserves their current engine, defaults and ledger. Do not backfill or reinterpret all existing Leagues when the release loads.
- Legacy template IDs stay readable. Template provenance may initialise a new draft but cannot remain the switch enabling a new capability. Cover ordinary manually created legacy records as well as template-created ones.
- Editing an existing record starts from its effective saved configuration, not today's template defaults. Patch only approved changed fields. Do not opportunistically write a schema/version upgrade while changing a name or schedule.
- Reuse current stable IDs for players, teams, rounds, fixtures, cards and transactions. New record graphs need stable operation IDs and idempotent retry. Resolve placeholders/group membership authoritatively before committing dependent entrants.
- Confirm transaction boundaries for multi-record creation during the first extraction. Where parent/child creation currently spans requests, add an atomic, admin-authorised RPC or an explicit recoverable draft commit. Partially saved graphs must not publish scorecards, send draw notices or enter automatic progression. Retrying cannot create duplicate children or invitations.
- Backend validation must protect structure, group ownership, allowed fields and expected versions. Schema additions are additive and environment-specific. Generate migrations with the CLI, verify on test, and retain compatibility with the preceding frontend during deployment.
- Snapshot legacy Winter League, Swindle and ordinary custom-League outputs before changing dispatch. Compare effective rules, card scores, standings, cuts and paid/owed balances after each stage. Read-only production snapshots used for verification must stay private; commit anonymised fixtures only.

## 7. Ordered implementation increments

| Order | Deliverable | Exit gate |
| --- | --- | --- |
| 1 | Baseline fixtures and shared configuration/read adapter, unused by UI | Every legacy fixture resolves without changing any existing score/result/ledger; explicit table of supported combinations. |
| 2 | Shared dependency reducer, capability resolver and validator | Upstream-choice transitions clear incompatible effective settings; locked/inherited edits rejected identically outside the UI. |
| 3 | Shared creation/save layer wrapping all five existing engine families | Equivalent draft creates the same record graph; authorised, versioned, idempotent saves; no partial publication. |
| 4 | Direct Advanced setup plus Create Competition/League integration in test | All supported structures can be created directly; nested parent/child ownership is clear; current direct-only formats retained. |
| 5 | Guided Builder/template conversion and common review | All 20 presets can be manually reproduced; switching views preserves choices; no template unlocks unavailable controls. |
| 6 | Management integration and explicit backend dispatch | Edit/reopen parity; started-round safeguards; both Edge engines and database predicates agree; old records remain on compatible paths. |
| 7 | End-to-end regression, mobile and two-session verification | The acceptance matrix below passes; no unexplained legacy differences. |
| 8 | Staged release and controlled rollout | Fresh production ancestry, recovery point, exact staged build checked, backend/frontend compatibility verified and production smoke checks pass. |

These increments are dependency-ordered review units, not an instruction to release an incomplete configuration system. Keep incomplete entry routes unavailable in production; use test-only rollout controls until end-to-end parity is complete.

## 8. Acceptance and regression matrix

| Test group | Required evidence |
| --- | --- |
| Route equivalence | For each of 20 templates, equivalent guided/direct drafts normalise identically. Compare saved parent and child rules while ignoring generated IDs/timestamps/provenance only. Also cover current non-template scoring formats. |
| Scored equivalence | Same golfers, course, gross scores and settings produce the same hole totals, team totals, final ranks, countback, handicap carry-forward, winnings/paid/owed and progression through either route. |
| Choice changes | Individual↔pairs/team; Stableford↔stroke↔matchplay where valid; one↔multiple rounds; prizes/provisional on/off; fixed teams↔playing groups; cash-independent cuts. Check save/reopen for invisible leftovers. |
| Existing Winter League | 90%/locked HI, current plus-handicap rule, team cuts split equally, solo card counts, different playing days/groups, best-X/cancelled weeks, release embargo and 2s payments unchanged. |
| Existing Swindle/Roll-up | Archived imports, front/back/overall awards and countback, one-prize pass-down, linked/independent cuts, recoveries, fees/frozen event terms and historical payment confirmations unchanged. |
| Matchplay | Singles/pairs/shared-ball, byes/odd entrants, group qualification, two-leg knockout aggregate ties, deadlines, concessions/sudden death and forecasted League playoffs. Compare manual and automatic progression. |
| Team/inter-club | All current session plans/result modes; club squads; resting golfers; valid/duplicate lineups; fixtures and child matches; tied aggregate playoff; corrections; published/started session locks. |
| Course/schedule | Immutable per-round snapshots; multiple courses/tees; valid supported 9/18-hole combinations; winter route/order; custom library absent on participant device; cancellation and entry/release boundaries. |
| Persistence/concurrency | Real signed-in save/reopen, two sessions editing different configuration fields, same-field conflict, config versus live score save, interrupted creation/retry, offline queue, protected draft refresh. No duplicated graph or lost unrelated edits. |
| Access/invitations | Owner/admin allowed, member/nonmember denied; authoritative placeholder/claimed identities; inherited rosters; notifications only after committed changes and ordered draw names retained. |
| Public/mobile | In-app/public results agree, show/hide and privacy preserved; 390px/iPhone layouts, badge viewer, accordions and controls usable with no overflow or app errors. |
| Server protection | Run migration/RPC rollback fixtures in test, negative authorisation tests, scheduler authentication, source-version conflict/retry, source packaging parity and environment separation. |

Existing tests to extend: `competition-builder-v1`, `competition-builder-organiser`, `competition-roster-policy`, `season-competition`, `builder-lifecycle-release`, `team-event-backend`, `matchplay-series-model`, `matchplay-competition`, `rollup-configuration`, `swindle-finance` and `swindle-season-replay`. Also run the record-store/edit-protection suite, the full test suite and production build. New tests must exercise outcomes and failure cases, not just assert which helper was called.

## 9. Release sequence and recovery

1. At authorisation, fetch current main and inspect the actual serving deployment. Rebase/reconcile all intervening fixes; rerun `check-release-baseline.mjs` with that production SHA. Retain a source recovery branch and deployed backend versions.
2. Run full tests/build; apply additive migrations and deploy shared engines to the isolated environment. Verify all supported routes, saved settings and started-record locks with real authenticated sessions.
3. Stage the exact production candidate with production environment settings without assigning live domains. Verify assets, public results and runtime errors. Capture the completed test matrix and any remaining limitations.
4. Before promotion, verify production has not changed. Deploy backward-compatible database/Edge changes, verify them, then promote the tested frontend. Reconcile main with the released source.
5. Read-only post-release checks: existing live/archived results, public sharing, scheduled progression, save errors and Money balances. Test writes belong in a disposable test group, never active competitive rounds.
6. If a defect appears, stop exposing new creation routes and preserve data. Prefer a forward fix. Any proposed older-build rollback must explain removed changes and requires explicit approval; disabling a UI route cannot itself undo schema changes or new records.

## 10. Ready-to-start checklist

- Product behaviour and supported scope agreed in conversation.
- Current route audit and affected source/engine/backend files mapped.
- Shared-model boundary, ownership, legacy handling and downstream clearing rules specified.
- Eight implementation increments and their exit gates defined.
- Acceptance matrix and production/recovery sequence specified.
- Application changes, migrations, deployment and new test implementation remain unstarted until the owner gives the go-ahead.

The first authorised coding step is increment 1, based on the then-current production source. No further design approval is needed for routine implementation choices within this scope. Escalate only a discovered behaviour conflict which cannot preserve the agreed rules or existing competitions.
