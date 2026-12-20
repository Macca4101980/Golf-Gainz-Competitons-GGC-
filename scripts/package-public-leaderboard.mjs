import { mkdir, copyFile } from "node:fs/promises";
const dir = new URL(
  "../supabase/functions/beta12-public-leaderboard/",
  import.meta.url,
);
await mkdir(dir, { recursive: true });
for (const name of [
  "publicLeaderboard.js",
  "leaderboardVisibility.js",
  "historicalSwindle.js",
  "leagueDisplay.js",
  "seasonCompetition.js",
  "resultVisibility.js",
  "scoring.js",
  "swindle.js",
  "swindleFinancialRules.js",
  "swindleRules.js",
  "winterLeague.js",
  "countingRules.js",
  "groupScoring.js",
  "advancedScoring.js",
  "pairing.js",
  "competitionCourse.js",
  "scoreInput.js",
  "eclectic.js",
  "roundSchedule.js",
])
  await copyFile(
    new URL("../src/" + name, import.meta.url),
    new URL(name, dir),
  );
