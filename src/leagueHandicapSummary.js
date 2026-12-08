// Select a schedule slot, never a team's first missing result. A missed week
// must not leave that team's summary showing an old playing handicap.
export function currentLeagueHandicapWeek(comps, now = Date.now()) {
 const at = now instanceof Date ? now.getTime() : Number(now);
 if (!Number.isFinite(at)) return null;
 const weeks = (comps || [])
  .filter(c => c.status !== 'cancelled' && c.status !== 'draft' && Number.isFinite(Date.parse(c.starts)))
  .slice().sort((a, b) => Date.parse(a.starts) - Date.parse(b.starts));
 const started = weeks.filter(c => Date.parse(c.starts) <= at);
 return started.at(-1) || weeks[0] || null;
}

export function leagueHandicapSummary(team, competitionId, playerId) {
 const week = team.weeks?.find(w => w.compId === competitionId);
 return week?.playerHandicaps?.[playerId] ? {week, ...week.playerHandicaps[playerId]} : null;
}
