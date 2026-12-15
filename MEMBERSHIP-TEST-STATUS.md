> Update 15 December 2026: annual renewal, failed renewal, 3D Secure failure/recovery and actual Stripe event redelivery have now passed. See [current acceptance results](MEMBERSHIP-ACCEPTANCE-2026-12-15.md). Live backend secret installation and verification remain pending; payments and enforcement remain OFF. Historical checkpoints below are retained for audit.

> Released to production on 14 December 2026 with payments and enforcement OFF. See [release results](MEMBERSHIP-RELEASE-2026-12-14.md). The preparation record below describes the earlier checkpoints; its outstanding two-session gate was subsequently completed.

# GGC membership release preparation — payments OFF

Prepared 14 December 2026. Branch: membership-support-development; draft PR #151. Production baseline verified as f7eb1352589c85160ea30ef61d6f15c19df0c225, deployment dpl_M2EeNV6TvqB7bWJ8ZKy46RVFD2v6. The candidate includes this production commit. No main merge, production installation or promotion has been performed.

Free permits joining, scoring, results/money and existing appointed-admin work. Organiser costs £5.99/year for groups and standalone competitions. Pro costs £8.99/year for linked competitions, leagues, OOM, tours and knockout structures. Expiry preserves golf records and existing administration.

The candidate includes the membership accordion, expiry/renewal/history, audited complimentary grants, registered-account search, support reports/replies, diagnostics and billing review queue. Creation checks run in client and database. Signed payment fulfilment uses atomic receipt deduplication. The refreshed public leaderboard scoring bundle is byte-identical to src/groupScoring.js; application scoring source is unchanged.

## Current environment state

- Isolated test omgnfrybqiqgxnpwgfol: payments OFF and enforcement OFF, confirmed again during release preparation.
- Production yqwnbwkqjvqtdxvlscko: membership settings, memberships and billing-order tables confirmed absent. Production was not mutated. Database installation must precede publishing this frontend; missing tables would fail membership lookups on new-creation paths.
- The operator saved sandbox credentials and signing secret directly in Supabase. Actual signed fulfilment and authenticated checkout confirmed they work. Credentials are not in git or the frontend.
- Public sandbox defaults apply only to the exact isolated project. Production receives no defaults and requires explicit billing configuration. No live Stripe operation was performed.

## Verification

| Check | Result |
| --- | --- |
| Complete suite on source candidate 55f961c | 691 tests: 686 passed, 5 existing skips, 0 failures |
| Production build | Passed; existing bundle-size and lucide directive warnings |
| Ancestry against freshly verified production | Passed |
| Diff whitespace | Passed |
| Isolated database renewal/grant/permission checks | Passed; all fixtures and switch changes rolled back |
| Organiser manual purchase / early renewal | Signed sandbox fulfilment passed; another full year stacked on existing expiry |
| Pro recurring first payment | Signed sandbox invoice fulfilment passed |
| Duplicate receipt | Replay preserved identical expiry and ledger count |
| Authenticated in-app checkout launch | Passed using saved backend key, server catalog and customer ownership |
| Decline / recovery | Decline granted no membership/ledger receipt; replacement test card completed same checkout |
| Portal cancellation | Opened from GGC, cancelled renewal and preserved paid expiry |
| App reopen | Pro, expiry and renewal Off persisted in newly loaded GGC |
| Support report | Synthetic report 5adcdcf5 saved/reopened in another tab sharing the same login |

Provider receipts and event IDs: [STRIPE-SANDBOX-SETUP.md](STRIPE-SANDBOX-SETUP.md). The first payment checks used synthetic QA accounts; in-app checks used the isolated project's copy of the operator account. No real money was charged.

## Remaining acceptance gates

Annual automatic renewal is **untested end to end**. A sandbox clock was created, but connector advancement was unavailable and Dashboard verification could not be completed. The operator asked to defer this test. Do not label it passed.

Independent authenticated two-session save/reopen and cross-account browser checks remain outstanding. Shared-login tabs are not independent sessions. Automated ownership/RLS tests do not replace the production-promotion requirement in AGENTS.md. 3DS and full Stripe event redelivery also remain unverified; database receipt replay is narrower coverage.

Keep PR #151 draft. These gaps prevent claiming commercial-payment readiness. A payments-off production rollout still needs the independent-session gate and a release decision. Live Stripe catalog/webhook/portal configuration and payment/enforcement activation require separate decisions. Automatic tax remains disabled under the current no-VAT-collection instruction.

## Existing unrelated warning

The browser retains a pre-existing conflict for card 65fa6d72-b8a8-46b8-9409-7300dae8850a, gross[6] (hole 7), cloud update 9 December 2026 23:22 UTC. No disputed score was overwritten. This is not membership denial.

Deployment sequence and recovery guidance: [MEMBERSHIP-RELEASE-RUNBOOK.md](MEMBERSHIP-RELEASE-RUNBOOK.md).

## Staged source candidate

Application source 55f961c73d1eef5e3b9af9940d62243ba0f510a2 is READY on the isolated test project: deployment dpl_BNsgs3Nt1hH6UdfMTYP7K2d84TtL, https://ggc-isolated-test.vercel.app. Its Vercel metadata matches the tested source. Subsequent release-preparation edits change documentation and recorded baseline metadata only. Production deployment remains dpl_M2EeNV6TvqB7bWJ8ZKy46RVFD2v6.

Authenticated smoke on the staged build passed: My Golf loaded Pro with the saved expiry and renewal Off; both purchase buttons displayed CHECKOUT NOT OPEN YET and were disabled, and the restrictions-disabled notice remained visible. No score or profile edits were submitted.
