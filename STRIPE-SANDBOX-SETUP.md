> Update 15 December 2026: annual renewal, failed renewal, 3D Secure failure/recovery and actual Stripe event redelivery have now passed. See [current acceptance results](MEMBERSHIP-ACCEPTANCE-2026-12-15.md). Live backend secret installation and verification remain pending; payments and enforcement remain OFF. Historical checkpoints below are retained for audit.

# GGC sandbox connection

Sandbox authorised: Golf Gainz Comps sandbox (`acct_1UmJYuFa8w7Z1VNA`).

| Tier | Manual one year | Automatic annual |
| --- | --- | --- |
| Organiser (£5.99) | price_1UmgobFa8w7Z1VNAkJjDRMP9 | price_1UmgokFa8w7Z1VNAz18NO4cG |
| Pro (£8.99) | price_1UmgocFa8w7Z1VNAsRmfFLha | price_1UmgolFa8w7Z1VNAcdAse07O |

All four Stripe Checkout sessions were created in sandbox mode with the expected amounts and zero tax. These checks validate session creation only, not payment completion or GGC fulfilment.

The operator confirmed no VAT registration/collection. Automatic tax collection is explicitly disabled. Cross-border tax and future registration still need review before wider commercial release.

The sandbox API key was saved by the operator in Supabase. A temporary backend check confirmed that a test key is present and successfully reads the sandbox Organiser price. No credential was returned or added to source. The diagnostic code was removed after verification.

The membership and webhook functions now resolve the sandbox catalog and return URL automatically, only when SUPABASE_URL exactly matches the isolated test project. Other projects receive no sandbox defaults. Live Stripe mode, foreign price overrides and a production return URL are rejected on the isolated project. Both functions require a test key on that project.

Webhook endpoint `we_1UmhHjFa8w7Z1VNAUbuhQaT3` is enabled in the sandbox at https://omgnfrybqiqgxnpwgfol.supabase.co/functions/v1/ggc-stripe-webhook. Endpoint API version: 2026-09-30.endive. It subscribes to the 12 events exported by STRIPE_MEMBERSHIP_EVENTS (checkout, subscription, invoice and risk lifecycle events).

## Signed delivery verification

The saved webhook secret was verified using real Stripe sandbox delivery. Synthetic customer `cus_VoK9nOGXtJlQSK` and trial subscription `sub_1UmhVoFa8w7Z1VNAyw1qqHS4` generated:
- Subscription-created event `evt_1UmhVpFa8w7Z1VNATTmJPpCE`.
- Zero-value invoice-paid event `evt_1UmhVpFa8w7Z1VNAnfMZkKKN` for invoice `in_1UmhVoFa8w7Z1VNAvke2crcP`.

Both appear in Stripe's `delivery_success=true` results with zero pending webhooks. This confirms signed delivery was accepted. The fixture deliberately has no GGC billing-account mapping, so the handler acknowledges it as unrelated; this is not proof of paid membership fulfilment. No payment method was added. The trial is scheduled to cancel one hour after customer creation, and missing-payment-method end behavior is cancel.

At that earlier handshake-only stage, membership count remained zero. Payments and enforcement remain OFF. Focused membership/configuration tests: 18 passed. Full suite and build from the preceding candidate: 686 passed, 5 existing skips; build passed.


## Completed test-card checks — 14 December 2026, 22:21–22:25 UTC

The operator explicitly approved temporary isolated sandbox checkout activation, test-card purchase/renewal/cancellation, and restoration to OFF. Only synthetic QA Golfer 3 and QA Golfer 4 were used. Stripe public test Visa 4242 was entered through hosted Checkout. No real card or live payment was used.

| Check | Verified result |
| --- | --- |
| Organiser manual £5.99 | Signed checkout webhook marked order dfeba58a-952e-47c0-b6aa-ffe08501f2f6 paid and granted tier 2 until 14 December 2027 22:21:18 UTC. |
| Pro automatic £8.99 | Signed invoice webhook granted tier 3 until 14 December 2027 22:24:30 UTC, with auto_renew true and active subscription sub_1UmhfXFa8w7Z1VNA2tIBALjO. |
| Early Organiser renewal £5.99 | Second paid checkout, order 1ae5f0f8-9d27-4907-8ee3-91102e998773, extended existing expiry to 14 December 2028 22:21:18 UTC. |
| Duplicate receipt | Re-executing fulfilment for the same second checkout returned the same 2028 expiry; no extra year. This tests database receipt idempotency, not Stripe event redelivery. |
| Cancel recurring Pro | Cancelled the synthetic Stripe subscription immediately without proration/final invoice. Signed lifecycle webhook set status canceled and auto_renew false, preserving paid expiry in 2027. |
| Restored switches | payments_enabled=false and enforcement_enabled=false, read back at 22:25:41 UTC. Production was not mutated. |

Receipt keys:
- checkout:cs_test_a0CPhue50UnFm7jNm8dLE5Mi9lgxNi8zj6E6ZY1Q0gZoOH2RPycWm8La4G
- invoice:in_1UmhfWFa8w7Z1VNAopTqc1rV
- checkout:cs_test_a0ntszWLWc1gSrIMS186vP6wjfgNaJgBY2rhUmkMwgGeTXU3IauEswR0sJ

Scope and remaining checks: these sessions were initiated through the connected Stripe API after real GGC checkout reservations and customer mappings, then paid in hosted Checkout; the deployed backend used its saved key and signing secret for actual fulfilment. The authenticated in-app checkout creation path and its write permissions were not exercised. Future automatic annual billing, decline/3DS flows, full Stripe event redelivery, and independent two-session save/reopen checks remain unverified. Earlier automated suite/build results still apply; this turn changed documentation only. The synthetic memberships and three payment-ledger receipts are retained for review.

Production activation remains blocked on the remaining acceptance checks and a separate release decision.

## In-app acceptance checks — 14 December 2026, 22:41–22:44 UTC

Used the existing authenticated operator session on **ggc-isolated-test.vercel.app only**. This is the test project's copy of the operator account; production was unchanged. Checkout was temporarily enabled, with enforcement continuously OFF.

- **Authenticated launch passed:** My Golf → Manage Membership → Automatic → Choose Pro created customer cus_VoKaVyLOBnLu1y and order 682ac984-8c6d-437a-ae20-ac8bce137020 using the deployed membership function and saved restricted test key. Hosted Checkout showed £8.99/year.
- **Decline passed:** public Stripe decline test card 4000…0002 displayed “Your card was declined. Try another payment method or card.” A database read at this point confirmed zero membership rows and zero payment-ledger rows for the test-project operator.
- **Recovery passed:** changed to public Stripe test Visa 4242; the same checkout completed. Signed invoice.paid and checkout/session/subscription events granted Pro until 14 December 2027 22:42:01 UTC and enabled automatic renewal.
- **App display passed:** return to GGC displayed “Pro member — Valid to 14/12/2027”, Active, £8.99/year and automatic renewal Enabled.
- **Billing portal launch passed:** Manage Stripe Billing / Cancel Renewal opened the matching Pro plan, with £8.99 next due 14 December 2027.
- **Portal cancellation passed:** Cancel plan → Confirm showed “Plan canceled”, access ends 14 December 2027. The signed subscription.updated event set auto_renew=false without changing valid_until.
- **Reopen passed:** returned through the portal link, loaded the authenticated GGC profile anew, opened My Golf and expanded membership; Pro remained Active until 14 December 2027 and automatic renewal showed Off.
- **Restored switches:** payments_enabled=false and enforcement_enabled=false, read back 22:44:03 UTC.

Stripe identifiers: checkout cs_test_a0G1xQdTZ96Ffe9xppqqfxHlviwRaJkom8eyKhIk2FXtzGQaN0KT09W1Xq; subscription sub_1UmhwxFa8w7Z1VNA26TqDy9i. Accepted events: evt_1UmhwzFa8w7Z1VNAdU8FIHZ6 (subscription.created), evt_1UmhwyFa8w7Z1VNASCjaKhnz (checkout.session.completed), evt_1UmhwyFa8w7Z1VNAKrKPm6Je (invoice.paid), evt_1UmhyBFa8w7Z1VNAk0PsHDZx (subscription.updated).

**Annual time advancement still blocked:** created and attached test clock clock_1UmhwRFa8w7Z1VNANETra7wS to this sandbox customer before successful checkout. The connector exposes creation but did not expose retrieve/advance operations across descriptive and exact-path searches. Dashboard fallback reaches a Stripe sign-in page with no authenticated session. Need Dashboard sign-in to resume the synthetic subscription and advance to the annual renewal. No request for broader API permissions or secret-key disclosure is needed.

The existing retained scorecard-save conflict remains untouched. No code changed during these checks. Prior automated suite/build results remain applicable. This reopen check uses the same authenticated identity; independent authenticated two-session conflict testing and 3DS/event-redelivery tests remain separate unverified coverage.
