# Golf Gain integration: GGC-side foundation

Status: test site only. A read-only export Edge Function is implemented, with
exports disabled by default. No Golf Gain API is called and no stats are
currently exported. Real linking and partner identity configuration are pending.

## Existing GGC interfaces

- `ggc_my_golf_gain_link_status()` uses the signed-in GGC user. It returns
  `linked`, `testing`, `linkingAvailable` (currently false), and `linkedAt`.
- `ggc_unlink_golf_gain()` revokes only the signed-in user's active link. It
  preserves their saved stats and returns the updated status.
- `ggc_save_my_hole_stats(...)` and the table's write policies require an active
  verified link or the server-controlled test override. A disabled checkbox is
  not the enforcement boundary.
- `public.ggc_golf_gain_links` stores the GGC auth subject, provider subject,
  consent timestamp, link/revocation timestamps and `round_stats:read` scope.
  Users can read only their own link and revoke it. They cannot create links,
  change the provider identity, broaden scope, or reactivate revoked links.
- `private.ggc_golf_gain_config.stats_test_mode` defaults false. It is enabled
  on the isolated test database only. Clients cannot change it.

## UI

Personal tracking is hidden for all shared/selected-shot formats: Texas and
pairs scrambles, Florida, Shamble, Foursomes, Greensomes, Gruesomes and
Pinehurst/Chapman. Singles and pairs matchplay (including Nassau) are also
excluded because gimmes/concessions do not describe actual strokes or putts.
The shared eligibility rule applies to both scorecard screens, suppresses
previously enabled stats and stops loading or saving stats in those formats.
Own-ball individual, better-ball, aggregate, multiplier and group formats
remain eligible. Winter League uses its underlying better-ball format;
Eclectic stats remain attached to each played round. Unknown formats default
to hidden until reviewed. Selected-drive tracking is a separate team feature.

New rounds always start unticked. Without a verified link (and outside test
mode), the checkbox is greyed out. The adjacent info button stays usable and
offers Link Golf Gain. That currently opens an honest unavailable explanation;
it does not send a request or imply that either account is connected.

A linked account remains optional on each round. The info panel offers Manage
connection and Disconnect. Test mode is identified inside the info panel, with
an explicit statement that nothing is sent to Golf Gain.

The synthetic `/qa/index.html` viewer has separate Test mode, Not linked, and
Linked simulation choices. Its mock link never provisions a real account link.

## Required from Golf Gain before enabling linking

1. Provider subject format and an authenticated way to verify the signed-in
   Golf Gain account; email alone is not proof of account ownership.
2. The approved linking/consent flow, callback URLs for live and isolated test,
   request expiry, replay protection and unlink/revocation notifications.
3. Confirm the partner JWT issuer, public JWKS URL and audience against the
   proposed export contract in `golf-gain-stats-openapi.json`. Dan's backend
   signs short-lived tokens for the authenticated Golf Gain subject; GGC uses
   jose to verify them against the configured issuer/audience/public keys.

Use an established account-linking protocol/library. GGC must bind consent to
both verified subjects and the agreed scope before a trusted GGC adapter writes
an active link. Never expose a Supabase service key to Golf Gain or a browser;
partner calls must pass through a dedicated authenticated GGC integration API.

## Implemented read-only export (disabled pending agreement)

`GET /functions/v1/ggc-golf-gain-stats` lists the caller's eligible opted-in
rounds; `competition_id` plus `round_key` selects a round detail. No caller-
supplied GGC user ID or email is accepted. Pagination is bounded; use
`next_offset`, including after an empty filtered page. Reconcile full listings
on refresh rather than assuming a stable increment-only stream.

The function's own JWT authentication replaces Supabase gateway authentication
for this external issuer: deploy **this function only** with `verify_jwt=false`.
It remains closed unless `GGC_GOLF_GAIN_EXPORT_ENABLED=true` and all three
`GOLF_GAIN_JWT_ISSUER`, `GOLF_GAIN_JWKS_URL`, `GOLF_GAIN_JWT_AUDIENCE` settings
are configured. JWTs must have `typ=at+jwt`, `sub`, `iat`, `exp`, and the scope
`round_stats:read`; ES256/RS256 and a maximum five-minute lifetime are supported.
GGC database credentials never leave the Edge Function. Do not turn on exports
or provision real links until the verified linking/consent flow is connected.

The export rechecks the active link before responding, checks canonical player
ownership, and returns only whitelisted round, score and stat fields. It omits
stats for all shared-shot/matchplay formats. Provisional score and stat values
are masked using the same visibility rule as GGC, including malformed embargo
settings. Eclectic exports select the actual requested round, never the
best-hole aggregate. Missing, N/R and withheld scores have separate statuses.
No raw records, peer data or contact details are returned. Notes are untrusted
user text. The API has no write operation, public CORS grant or response cache.

Tests cover auth/consent/ownership, revoke during a read, per-round opt-out,
format exclusions, pagination, visibility, missing/zero/N/R, Eclectic round
selection and nine-hole numbering. The helper packaging check prevents the
Edge Function's format/course/embargo rules drifting from the app:

```sh
node scripts/package-golf-gain-stats.mjs
node --test test/golfGainStatsApi.test.js
```

Production rollout still needs the partner configuration, verified linking,
cross-app tests with Dan, and an agreed per-user polling/rate-limit policy.
The isolated endpoint is not a mock success service and returns HTTP 503 while
disabled. This change requires no database migration or write permission.

Exports must require the active link and consent on every request. **Test mode
must never authorize external export.** Unlinking must prevent subsequent
exports immediately. Do not create provider sessions or links from a user ID,
email field, or browser-local flag.

Export only that golfer's own scores and optional stats, with their course/tee
snapshot, hole numbers and the agreed units. Preserve separate Eclectic days
and legacy rounds using `competition_id` + `round_key`; keep 9-hole numbering,
blank values and N/R distinct. Never export another player's card, private
group data, chat, payments, or competition-wide hidden results.

The current stats schema supports tee-shot result, GIR, putts, penalties,
tee/approach club, first-putt distance in feet, and a note. It does not infer
strokes-gained values. Extra fields and calculations require a shared contract.
