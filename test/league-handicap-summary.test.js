import test from 'node:test';
import assert from 'node:assert/strict';
import {currentLeagueHandicapWeek, leagueHandicapSummary} from '../src/leagueHandicapSummary.js';
import {leagueDisplayTable} from '../src/leagueDisplay.js';
import {winterLeagueSeasonFixture} from './fixtures/winter-league-season.js';

function fixture() {
 const {league, state} = winterLeagueSeasonFixture();
 state.comps.forEach((c, i) => {c.status = i < 6 ? 'completed' : 'scheduled'});
 // Team 0 missed week 3; team 1 has played every week. Both must show week 7.
 const missedIds = new Set(league.teams[0].memberIds);
 state.cards = state.cards.filter(c => c.compId !== state.comps[2].id || !missedIds.has(c.playerId));
 return {league, state, at: Date.parse(state.comps[6].starts) + 86400000};
}

test('a missed past week cannot select an old handicap for either partner', () => {
 const {league, state, at} = fixture();
 const table = leagueDisplayTable(league, state, at);
 const current = currentLeagueHandicapWeek(table.comps, at);
 assert.equal(current.id, state.comps[6].id);
 for (const team of table.table) for (const playerId of team.memberIds) {
  const summary = leagueHandicapSummary(team, current.id, playerId);
  assert.equal(summary.week.weekNumber, 7);
  assert.deepEqual(summary.playingHandicap, team.weeks[6].playerHandicaps[playerId].playingHandicap);
 }
 const missed = table.table.find(t => t.id === league.teams[0].id);
 assert.equal(missed.weeks[2].points, null);
 assert.notEqual(missed.weeks[2].playerHandicaps[missed.memberIds[0]].playingHandicap, missed.weeks[6].playerHandicaps[missed.memberIds[0]].playingHandicap);
});

test('an unplayed current week is selected before any scorecards are saved', () => {
 const {league, state, at} = fixture();
 state.cards = state.cards.filter(c => c.compId !== state.comps[6].id);
 const table = leagueDisplayTable(league, state, at);
 const current = currentLeagueHandicapWeek(table.comps, at);
 for (const team of table.table) {
  const summary = leagueHandicapSummary(team, current.id, team.memberIds[0]);
  assert.equal(summary.week.weekNumber, 7);
  assert.equal(summary.week.points, null);
 }
});

test('current-week provisional cuts stay in the following week, not the current summary', () => {
 const {league, state, at} = fixture();
 state.comps[6].resultsEmbargo = {enabled:true, visibleThroughHole:15, releaseAt:new Date(at + 86400000).toISOString()};
 state.cards.filter(c => c.compId === state.comps[6].id).forEach(c => {c.gross = Array(18).fill(2)});
 const table = leagueDisplayTable(league, state, at);
 const team = table.table.find(t => t.id === league.teams[0].id), id = team.memberIds[0];
 const summary = leagueHandicapSummary(team, currentLeagueHandicapWeek(table.comps, at).id, id);
 assert.equal(summary.week.weekNumber, 7);
 assert.ok(team.weeks[6].cut > 0);
 assert.ok(team.weeks[7].playerHandicaps[id].adjustment < summary.adjustment);
 assert.equal(currentLeagueHandicapWeek(table.comps, Date.parse(state.comps[7].starts)).id, state.comps[7].id);
 assert.equal(leagueHandicapSummary(team, state.comps[7].id, id).adjustment, team.weeks[7].playerHandicaps[id].adjustment);
});

test('selection advances at the scheduled start and does not depend on input order', () => {
 const {state} = fixture(), at = Date.parse(state.comps[7].starts), comps = [...state.comps].reverse();
 assert.equal(currentLeagueHandicapWeek(comps, at - 1).id, state.comps[6].id);
 assert.equal(currentLeagueHandicapWeek(comps, new Date(at)).id, state.comps[7].id);
 assert.equal(comps[0].id, state.comps.at(-1).id);
});

test('before the season uses the first scheduled week and after the season uses the last', () => {
 const {state} = fixture();
 assert.equal(currentLeagueHandicapWeek(state.comps, Date.parse(state.comps[0].starts) - 1).id, state.comps[0].id);
 assert.equal(currentLeagueHandicapWeek(state.comps, Date.parse(state.comps.at(-1).ends) + 1).id, state.comps.at(-1).id);
});

test('cancelled weeks, unpublished drafts and invalid dates cannot replace the current week', () => {
 const {state, at} = fixture();
 state.comps[6].status = 'cancelled';
 state.comps[7].status = 'draft';
 state.comps[8].starts = 'invalid';
 assert.equal(currentLeagueHandicapWeek(state.comps, at).id, state.comps[5].id);
 assert.equal(currentLeagueHandicapWeek(state.comps, Date.parse(state.comps[7].starts)).id, state.comps[5].id);
 assert.equal(currentLeagueHandicapWeek([], at), null);
 assert.equal(currentLeagueHandicapWeek(state.comps, NaN), null);
});

test('missing weekly data does not present a profile handicap or another week as playing handicap', () => {
 assert.equal(leagueHandicapSummary({weeks:[]}, 'missing', 'a'), null);
 assert.equal(leagueHandicapSummary({weeks:[{compId:'other', playerHandicaps:{a:{playingHandicap:10}}}]}, 'missing', 'a'), null);
});

test('summary preserves scratch and plus handicaps without changing any weekly scores or standings', () => {
 const {league, state, at} = fixture(), table = leagueDisplayTable(league, state, at);
 const before = structuredClone(table), saved = structuredClone(state);
 for (const team of table.table) for (const id of team.memberIds) leagueHandicapSummary(team, currentLeagueHandicapWeek(table.comps, at).id, id);
 assert.deepEqual(table, before);
 assert.deepEqual(state, saved);
 for (const value of [0, -4]) assert.equal(leagueHandicapSummary({weeks:[{compId:'w', playerHandicaps:{a:{playingHandicap:value}}}]}, 'w', 'a').playingHandicap, value);
});
