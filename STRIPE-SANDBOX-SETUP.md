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

## Remaining credential step

In the Stripe sandbox, open the endpoint named **GGC isolated test membership confirmations** and copy its signing secret directly into the Supabase test project's Edge Function secrets as `GGC_STRIPE_WEBHOOK_SECRET`. Do not paste the value into chat, source, documentation or screenshots.

Until that secret is stored, the webhook returns 503 and payment completion is not ready. Payment and enforcement database switches remain OFF; they have not been activated by this change. Actual paid checkout, webhook delivery/replay, renewal and cancellation checks remain pending. No production deployment or real charge was made.


## Signed delivery verification

The saved webhook secret was verified using real Stripe sandbox delivery. Synthetic customer `cus_VoK9nOGXtJlQSK` and trial subscription `sub_1UmhVoFa8w7Z1VNAyw1qqHS4` generated:
- Subscription-created event `evt_1UmhVpFa8w7Z1VNATTmJPpCE`.
- Zero-value invoice-paid event `evt_1UmhVpFa8w7Z1VNAnfMZkKKN` for invoice `in_1UmhVoFa8w7Z1VNAvke2crcP`.

Both appear in Stripe's `delivery_success=true` results with zero pending webhooks. This confirms signed delivery was accepted. The fixture deliberately has no GGC billing-account mapping, so the handler acknowledges it as unrelated; this is not proof of paid membership fulfilment. No payment method was added. The trial is scheduled to cancel one hour after customer creation, and missing-payment-method end behavior is cancel.

Membership count remained zero. Payments and enforcement remain OFF. Focused membership/configuration tests: 18 passed. Full suite and build from the preceding candidate: 686 passed, 5 existing skips; build passed.

The next dependent step requires explicit approval to enable isolated sandbox checkout temporarily (enforcement stays off), run test-card purchase/renewal/cancellation tests, then turn checkout off again. Production remains unchanged.
