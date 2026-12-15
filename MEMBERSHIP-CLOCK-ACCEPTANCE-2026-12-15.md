# Membership clock acceptance — 15 December 2026

Membership time pauses whenever creation restrictions are off. Resuming carries finite paid and complimentary expiry dates forward and defers existing automatic renewal collection to the same date. Customer cancellation remains cancelled. New manual purchases can hold one year while paused; new automatic checkout is unavailable until timers run. Payments and restrictions have separate Super Admin switches.

## Verification

- Application suite: 709 passed, five existing skips. Production build and release ancestry checks passed against deployed commit `89d548db45a99c405f37d6844ffbd28810dd1d75`.
- Exact application candidate `414934f6c3ff5c190e6f20fb4a56df5d4c7b6f63` staged on isolated Vercel deployment `dpl_Qz1tdw6qDEq2Uc4RKLinAtpR4GQk`, READY. Later commits only strengthen a test and add this acceptance record.
- Isolated PostgreSQL transaction passed: frozen purchases, early renewal, duplicate payment deduplication, paid and complimentary carry-forward, repeated switches, expired/unlimited protection, blocked paused automatic checkout, independent payment switch and service-only switch permissions. All transaction fixtures rolled back. The same script also passed in a fresh embedded PostgreSQL instance loaded with the membership schema and migration.
- Two independent authenticated QA sessions passed daily and Winter League card save/reopen for both Free and expired memberships. Last three holes persisted; stale writes were rejected without overwriting saved scores. These were real authenticated API sessions, not fresh iPhone UI tests.
- Actual deployed membership endpoint rejected a forged Super Admin field with HTTP 403. After temporary promotion of the synthetic QA account, resume and pause each completed with HTTP 200. Temporary role and card fixtures were removed; original QA membership restored. Test restrictions and payments returned to OFF, clock paused, no transition pending.
- Actual Stripe sandbox lifecycle used the exact shared clock module: initial £8.99 test payment; pause after 30 days; advance beyond original annual renewal (invoice void, £0 collected); resume with remaining 335 days; exact carried-forward trial/renewal anchor; no new charge one minute before that date; exactly one £8.99 renewal afterward. Resume generated no proration charge. Clock `clock_1UmwgeFa8w7Z1VNAgeazZAE3` and subscription `sub_1UmwgfFa8w7Z1VNAwhCI7gFF` were deleted with their disposable fixture. An earlier connector probe fixture was also deleted. No live charge was made.
- Unit cases cover duplicate switch retries, distinct pause-cycle idempotency keys, preserving cancellation, wrong account/environment/price/quantity, outstanding invoice and external-pause protection, interrupted database confirmation after Stripe success, and overlapping webhook/resume reconciliation.
- Production migration applied; membership endpoint v9 and webhook v9 deployed with bundle hashes identical to isolated membership v10 and webhook v5. Direct authenticated settings updates and clock-finalization RPC execution are denied. Diagnostics disabled again with JWT verification required.

## Release state

Keep production payments ON and creation restrictions OFF, with membership timers paused. Do not enable production restrictions as a release test. Existing scorecard and competition records are unchanged. An unsafe external billing state prevents completion and leaves a recoverable switch operation for review; it never silently forgives debt or reactivates a customer cancellation.
