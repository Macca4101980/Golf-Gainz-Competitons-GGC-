# Membership payment acceptance — 15 December 2026

Production application baseline: 9512d3a373cb0b74eaa8e1d0efc87041b9d7a280. This work changes documentation and Stripe configuration only; application/scoring/authentication sources are unchanged.

## Remaining sandbox acceptance gates completed

All charges below used Stripe sandbox test payment methods. No real funds were collected.

| Gate | Observed result |
| --- | --- |
| Annual automatic renewal | Advanced clock clock_1UmhwRFa8w7Z1VNANETra7wS past its annual boundary. Invoice in_1UmrH1Fa8w7Z1VNAvghO4rgT paid 899 GBP pence, billing_reason=subscription_cycle. Signed invoice.paid event evt_1UmrH7Fa8w7Z1VNAL5BErJAa extended the test operator membership to 14 December 2028 23:42:01 UTC. |
| Failed subsequent renewal | Attached Stripe's pm_card_chargeCustomerFail fixture, advanced another annual cycle. Invoice in_1UmrIPFa8w7Z1VNAlqKp0wv7 remained open with amount_paid=0; subscription became past_due. Event evt_1UmrIeFa8w7Z1VNABhKL2tZw was recorded with review_required=true. GGC expiry and receipt count remained unchanged (two receipts); automatic renewal displayed Off. |
| Actual Stripe event redelivery | Resent evt_1UmhwyFa8w7Z1VNAKrKPm6Je to the existing sandbox webhook we_1UmhHjFa8w7Z1VNAUbuhQaT3 via Stripe's events retry API (the route used by the official CLI). Stripe subsequently reported pending_webhooks=0. GGC expiry and receipt count remained unchanged. This covers real provider redelivery, beyond the earlier database replay check. |
| Failed 3D Secure | Hosted sandbox Checkout showed Stripe's 3D Secure 2 Test Page. Choosing Fail returned an authentication error. Synthetic Organiser account ab6ef69a-5804-47ae-9b86-38f8ef7a62ac retained its original 2028 expiry and two receipts. |
| Successful 3D Secure recovery | Retried the same Checkout and chose Complete on the simulated authentication page. Checkout returned to GGC. Signed fulfilment for cs_test_a0KfWFFI1w4LKvDR91Sdmu9zoBqcqqW6hT16SAEvBS3q5I1dN78uueADnK recorded 599 GBP pence at 08:43:11 UTC, adding exactly one year (expiry 14 December 2029 22:21:18 UTC, three receipts). |

The test operator's clock subscription sub_1UmhwxFa8w7Z1VNA26TqDy9i was canceled without final invoicing or proration after testing. GGC retained the paid expiry and auto_renew=false. These membership extensions are isolated test fixtures only.

The temporary sandbox-only helper used the existing backend test key, fixed fixture IDs, a high-entropy private request token and a two-hour expiry. It never returned credentials. It was replaced with a disabled 410 handler with JWT verification enabled; local access material was removed. Production received no helper. Both test switches were restored/read back OFF.

## Live preparation completed — checkout remains OFF

The live account acct_1UmdEYFC7QdhwtBF already contained all four correct GBP prices; no duplicate products were created.

| GGC server catalog key | Live Stripe price | Amount |
| --- | --- | --- |
| 2_manual | price_1UmdXJFC7QdhwtBFqn9kqIwP | £5.99 once, one year |
| 2_automatic | price_1UmdfkFC7QdhwtBF7sX7YIUD | £5.99 annually |
| 3_manual | price_1UmdYAFC7QdhwtBFPVQbhbJp | £8.99 once, one year |
| 3_automatic | price_1Umdg0FC7QdhwtBFUurTJci1 | £8.99 annually |

Created default live billing portal configuration bpc_1UmrGwFC7QdhwtBFIbnHpD5H. It permits invoice history, payment-method updates and cancellation at paid-period end, with no proration. Customer profile editing and subscription/tier changes are disabled. Return URL: https://golfgainzcomps.co.uk.

Created live webhook we_1UmrHFFC7QdhwtBF3TEGXZgL at https://yqwnbwkqjvqtdxvlscko.supabase.co/functions/v1/ggc-stripe-webhook, API version 2026-11-18.endive, subscribing only to the twelve events exported by STRIPE_MEMBERSHIP_EVENTS. It was immediately disabled pending secure production configuration. No signing secret is stored in this repository.

Production readback: payments_enabled=false, enforcement_enabled=false, billing_orders=0. No live checkout or charge was created.

## Remaining production installation gate

The Supabase connector does not expose secret management. The production secrets Dashboard currently requires sign-in. Complete secure backend configuration before claiming production payment readiness:

- GGC_STRIPE_KEY: a live restricted key with the existing integration's required permissions, entered directly into Supabase secrets.
- GGC_STRIPE_WEBHOOK_SECRET: the signing secret for the live endpoint above, entered directly into Supabase secrets.
- GGC_STRIPE_LIVE: true (selects the Stripe environment; does not enable checkout).
- GGC_APP_URL: https://golfgainzcomps.co.uk
- GGC_STRIPE_PRICES: {"2_manual":"price_1UmdXJFC7QdhwtBFqn9kqIwP","2_automatic":"price_1UmdfkFC7QdhwtBF7sX7YIUD","3_manual":"price_1UmdYAFC7QdhwtBFPVQbhbJp","3_automatic":"price_1Umdg0FC7QdhwtBFUurTJci1"}

Then validate production-specific price/key mode, portal configuration and signed webhook delivery, enabling the webhook once its secret is installed. Keep payments_enabled and enforcement_enabled OFF until the separate activation decision. No real-card test has been authorized. Automatic tax collection remains OFF under the existing instruction; this setting does not determine legal VAT obligations.
