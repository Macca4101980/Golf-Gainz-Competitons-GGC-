# GGC membership screens — production release

Released 14 December 2026, approximately 23:20 Europe/London, under explicit operator instruction to complete the final session check and publish with payments/restrictions OFF.

Application release: main commit cbfea9d0906db0e23439f076b41b641c5f85714e, merged PR #151. Vercel deployment dpl_8EuFehUjjNoxAShbxd23wghdtaAv is READY and serves golfgainzcomps.co.uk. Its src and edge-function sources match tested candidate e04900f exactly. This report/baseline update is documentation only.

## Final acceptance check

The isolated project used two separate password-authenticated Supabase sessions for the same disposable account, verified by different session IDs, plus a third unrelated account. The test called the real deployed ggc-membership endpoint and real Auth/Data APIs; it was not a browser/device simulation or a mocked unit test.

Passed: save in A/reopen in B; cross-session duplicate-submission protection; membership tier/expiry matching in both sessions; denial of client membership writes; denial of foreign support/membership reads and privileged account search; checkout rejection while OFF; and continued authenticated reopening in B after A signed out. Temporary synthetic users, memberships and support rows were cleaned up and independently counted as zero. The short-lived isolated helper was replaced by a disabled 410 endpoint with JWT verification enabled. No helper was deployed to production.

The previously completed authenticated browser UI checks covered membership display, payment decline/recovery, billing portal cancellation and app reopen. The final two-session check above adds real independent API sessions; no claim of two physical browser/device coverage is made.

Full suite rerun: 691 tests, 686 passed, 5 existing skips, 0 failed. Build passed. Production ancestry and diff checks passed. Annual automatic renewal simulation, 3DS and full Stripe event redelivery remain unverified and are deferred before commercial payment activation.

## Production installation and readback

Applied membership_screens_payments_disabled through the migration system: foundation, billing, support/management and creation guard. Registered the operator using the independently verified production auth identity, rather than copying the isolated UUID. Deployed ggc-membership v1 and ggc-stripe-webhook v1. Their handlers authenticate tokens/signatures themselves. No live Stripe key or catalog was configured.

Readback after publication: payments_enabled=false; enforcement_enabled=false; memberships=0; billing_orders=0. RLS is enabled on the new exposed tables. Authenticated clients cannot execute fulfilment/admin-grant functions or directly update memberships. Unauthenticated membership POST returns 401. The webhook returns 503 Billing is not configured, as intended for the payments-off release.

Golf-record counts were unchanged across rollout: appFields 2870, audit 8295, cards 325, comps 91, courses 11, leagues 7, players 185, societies 22, societyInvites 18. No scoring records were edited or overwritten.

The production page loaded its sign-in screen in the cloud browser, which had no production login. Post-release verification therefore combines deployment/source verification, production backend/schema/readback checks and public startup; no authenticated production-browser membership screenshot is claimed.

Security-advisor output still lists existing public/authenticated definer functions and leaked-password protection disabled; no membership-specific finding was returned. Password/auth settings were preserved. These existing findings are separate from this release.

Payments and creation restrictions require separate future activation decisions. This release only publishes the membership/support screens and supporting backend. Reopening the installed PWA may be needed to fetch the new bundle.
