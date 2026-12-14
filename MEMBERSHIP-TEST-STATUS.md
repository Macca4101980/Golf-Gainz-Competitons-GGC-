# GGC subscriptions — isolated test

Production baseline verified on 14 December 2026: `f7eb1352589c85160ea30ef61d6f15c19df0c225` (`dpl_M2EeNV6TvqB7bWJ8ZKy46RVFD2v6`). Development branch: `membership-support-development`.

Free: join, score, view results/money and administer existing competitions when appointed. Organiser: £5.99/year, create groups and standalone events. Pro: £8.99/year, linked competitions, leagues, OOM, tours and knockout structures. Expiry preserves golf data and existing administration.

Implemented: compact membership summary and expiry, renewal choice/history, Super Admin registered-account search, complimentary tier/expiry/unlimited grants with audit trail and protection against shortening existing access, membership metrics, support reports/suggestions/save-failure tickets, golfer-visible replies, administrator ticket status/history, bounded save diagnostics and payment review queue. Server authorization rechecks verified identity and platform-admin membership on every privileged action. User-editable metadata is used only for directory display/search.

Checkout uses server-selected prices, customer and order ownership, a single pending order per user and Stripe idempotency keys. Manual renewal adds one calendar year to max(existing expiry, paid time). Automatic conversion starts billing after existing access; conversion within 48 hours of expiry requires manual renewal or waiting for expiry. Active tier changes and overlapping subscriptions are blocked before checkout pending a separately agreed upgrade policy. The Stripe billing portal handles cancellation; paid access remains until expiry. Final membership fulfilment runs only from signed payment events, with database deduplication by checkout/invoice resource. Zero-value trial invoices never grant another year. Failed payments, refunds, disputes and fraud warnings are retained for review; they do not delete golf records.

## Deliberately not enabled

Both `payments_enabled` and `enforcement_enabled` remain false on the isolated database. Production is unchanged. Dashboard switch activation remains locked pending explicit approval. A live Stripe account is connected, but no sandbox credentials or webhook signing secret are available in this workspace; no real payment has been attempted. Mock event tests are not an end-to-end Stripe payment test.

Before payment trials, configure a separate Stripe sandbox and server-side Supabase secrets: `GGC_STRIPE_KEY` (restricted key), `GGC_STRIPE_WEBHOOK_SECRET`, `GGC_STRIPE_LIVE=false`, `GGC_APP_URL=https://ggc-isolated-test.vercel.app`, and `GGC_STRIPE_PRICES` JSON with keys `2_manual`, `2_automatic`, `3_manual`, `3_automatic`. Each tier uses a separate Product; automatic Prices recur yearly. Never put secrets in Vite variables or this repository. Catalog IDs and key environment are validated before checkout.

Register the webhook at `/functions/v1/ggc-stripe-webhook` with events exported as `STRIPE_MEMBERSHIP_EVENTS`. Signature validation is performed inside the function. The membership endpoint verifies Supabase tokens using `auth.getUser`; both endpoints perform their own authentication. Portal configuration should permit cancellation and payment-method updates; do not enable arbitrary plan changes until an upgrade policy is implemented. Tax registration and price tax treatment must be reviewed before commercial activation; automatic tax is not enabled by this change.

## Verification

- `npm test`: complete suite, including membership permission matrix, verified login, forged admin/ownership rejection, switch-off checkout denial, current Stripe invoice shape, bad signatures/environments, failed payments, zero-value trials and cancellation preserving expiry.
- `npm run build` and production-ancestry check.
- `test/membership-database.sql`: isolated database transaction verifies early extension, duplicate protection, mismatched event rejection, active tier-change rejection, unauthorized grant rejection, unlimited-grant protection and existing-golf administration. Every fixture and temporary switch change is rolled back.
- Public leaderboard scoring bundle refreshed to match the existing production scoring source. Legacy selected-drive fixture corrected to omit an explicit minimum; production scoring implementation is unchanged.

Observed browser save warning: existing card `65fa6d72-b8a8-46b8-9409-7300dae8850a`, conflict at `gross[6]` (hole 7). Database card last changed 9 December 2026 23:22 UTC. This is a pre-existing local/remote score conflict, not membership denial. The disputed score was not overwritten.

Dot monitoring preparation consists of the protected metrics, ticket and diagnostic endpoints and payment review queue. No recurring task or outgoing notification has been enabled.

## Deployed browser validation

Deployment `dpl_3vYKS6LmRcshrRM8F2Mrf7hEGcW2` is READY at https://ggc-isolated-test.vercel.app, application commit `ba36ba72d8505213a1710deda1b815985d6e9aa2`. The final suite has 682 passed and 5 existing skips (687 tests total).

Authenticated browser checks confirmed the membership accordion, Free summary, account search for the known test administrator, member details/audit view, and support form. A clearly labelled synthetic support report saved (reference `5adcdcf5`) and reopened in a second browser tab. Both tabs shared the same signed-in account; this is not a distinct-session or cross-account isolation test. Complimentary grant behavior was verified in the rolled-back SQL tests; no persistent complimentary membership was issued in browser testing. Actual Stripe sandbox checkout and separate-session checks remain before release.
