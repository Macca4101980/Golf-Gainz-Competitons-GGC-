# Eclectic daily entry fees

Base checked against golfgainzcomps.co.uk on 20 December 2026 — b3426bd5c76b9caab39f9b76d42909f414382a0f (PR 170). This change uses the named roundSchedule from that release. It supersedes the earlier separate Eclectic scheduling patch. Do not apply both patches.

## Organiser
1. Under Competitions select Create Competition / Match. Choose a group, leave the league empty, and select Eclectic, 18 holes, one course and one tee.
2. Set the round count, choose gross or nett and tick **£3 per golfer per day started**. Set individual days and times in UK time. Verify the dates before saving. The daily schedule controls scoring.
3. Choose the golfers playing today on the start screen. The confirmation lists only new charges. Joining the competition is free. Starting one day incurs £3 even if the card stays unfinished. Reopening, clearing the draft or retrying that day cannot add another fee. In cloud mode start and submit online. On uncertain saves reload and check each golfer before retrying, since group cards save individually.
4. Results → competition → Entry fees & winnings shows each player's started days and balances to group admins. My Golf → My Money shows a golfer's own record. Record the full outstanding entry fees received or prizes paid independently. These are bookkeeping actions only. No payment is collected or sent.

Each start contributes exactly 100 pence to each pot. After closing and any embargo, the lowest score across each section of the accepted best-hole card wins. Nett uses strokes on the applicable holes. Every hole in a section needs a returned score. One golfer may win all three. Ties split equally with remaining pennies allocated by stable player ID. A pot with no qualifying card stays unallocated.

## Release
Run npm ci, npm test and npm run build. The extra database regression uses @electric-sql/pglite (npm install --no-save --package-lock=false @electric-sql/pglite, then node test/eclectic-entry-db.mjs). It operates in memory only.

Before rollout, stage 20261220074500_eclectic_entry_days.sql, the application and beta12-public-leaderboard together in isolation. Keep field-level sync enabled. Recheck authenticated starts from two sessions, save/reopen, the public results, organiser receipts and private balances on the hosted candidate. Confirm the current production commit and review the diff before an approved release. Apply the guard before exposing paid starts. No migration of previous cards or existing fees is needed.
