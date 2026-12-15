> Update 15 December 2026: annual renewal, failed renewal, 3D Secure failure/recovery and actual Stripe event redelivery have now passed. See [current acceptance results](MEMBERSHIP-ACCEPTANCE-2026-12-15.md). Live backend secret installation and verification remain pending; payments and enforcement remain OFF. Historical checkpoints below are retained for audit.

> The authorised payments-off rollout was executed on 14 December 2026. See [release results](MEMBERSHIP-RELEASE-2026-12-14.md). The sequence below is retained for operational reference. Live payment activation remains unauthorised.

# Membership release runbook — payments OFF

Prepared 14 December 2026 for draft PR #151. Authorised now: prepare/review and stage on the isolated test site. Not performed: main merge, production schema changes, production publication or live Stripe activation. Keep both payments and enforcement OFF.

## Candidate and gates

Re-read the deployment serving golfgainzcomps.co.uk before any release. If production changed from RELEASE-BASELINE.json, incorporate that commit and repeat affected checks. Run the production-ancestry script with the fresh SHA, the full test suite, build and diff checks. Stage the exact application source revision and verify deployment metadata.

Authenticated save/reopen and independent two-session checks remain production-promotion requirements under AGENTS.md. Shared-login tabs do not satisfy the independent-session gate. Use disposable test records and preserve the known disputed scorecard. Annual automatic renewal remains untested end to end after unsuccessful Dashboard verification; 3DS and Stripe event redelivery are also unverified. A payments-disabled rollout may be reviewed separately after the other release gates pass, but no commercial-payment readiness is claimed.

## Future production installation sequence

Production database: `yqwnbwkqjvqtdxvlscko`. Isolated test: `omgnfrybqiqgxnpwgfol`. Production membership settings/membership/billing-order tables were confirmed absent on 14 December. Do not publish the new frontend before its database dependencies exist: missing membership tables would fail new-creation lookups even with enforcement intended OFF.

Only execute these steps after release gates and the production release decision are satisfied:

1. Verify project identity, migration history, object definitions and a recovery checkpoint. These SQL files CREATE objects; do not rerun blindly against a partial installation.
2. Apply `supabase/membership-foundation.sql` through the migration system; settings default to payments=false and enforcement=false.
3. Apply `supabase/membership-billing.sql`, then `supabase/membership-management.sql`, then `supabase/membership-creation-guard.sql`. Read back both switches as false. No golf data migration is required.
4. Verify the operator's actual production auth UUID and register only that identity in `ggc_platform_admins`. Do not copy sandbox memberships, auth IDs, Stripe IDs, grants, support fixtures or credentials into production.
5. Deploy `ggc-membership` and `ggc-stripe-webhook` with their matching handler/config files and deno.json. Preserve the tested per-function gateway settings; both handlers verify their own authentication/signatures. Do not change global authentication settings.
6. For a payments-off installation, leave Stripe key/signing-secret/live-catalog configuration unset unless separate live setup is explicitly authorised. Without a key, billing stays unconfigured; the purchase switch independently rejects checkout. Sandbox defaults apply only to the exact isolated project. Never put secrets in Vite variables or git.
7. Validate authenticated settings/self-membership reads, protected support/admin endpoints and denial of direct client membership writes. Complete disposable save/reopen and two-session checks before promotion.
8. Publish the verified candidate only after those gates pass. Confirm serving SHA, production database binding, My Golf, unchanged score-saving/creation access, checkout unavailable and both switches false. Reconcile main and the serving release source.

## Payment activation is separate

Complete annual-renewal, failed-renewal, 3DS and event-redelivery coverage. Use production-specific Products/Prices, restricted key and signed webhook; explicitly configure `GGC_STRIPE_LIVE`, `GGC_APP_URL`, `GGC_STRIPE_PRICES` and server-side secrets. Verify exact GBP amounts, ownership, idempotency, expiry and portal cancellation/payment-method updates. Do not enable arbitrary portal tier changes before an upgrade policy exists. Review risk-event handling and reconciliation ownership. Automatic tax remains OFF under the current no-VAT-collection instruction; review tax obligations before commercial activation.

Obtain separate decisions for payments and for enforcement. Neither activates merely by publishing membership screens.

## Incident response

Switch new payments/enforcement OFF and verify readback. Preserve the signed webhook for already-completed payments, all ledgers/audits and golf records. Turning checkout OFF does not cancel subscriptions. Do not truncate tables or drop guards to hide failures. Any frontend rollback must identify removed changes and follow AGENTS.md approval rules.

Sandbox fixtures remain in test only. The test operator subscription is scheduled to cancel at paid-period end; GGC auto-renewal is already Off. The deferred clock can be revisited later without affecting production.
