import test from 'node:test';
import assert from 'node:assert/strict';
import {countingLimit} from '../src/countingRules.js';
import {winterLeagueTable} from '../src/winterLeague.js';
import {winterLeagueSeasonFixture} from './fixtures/winter-league-season.js';

function fixture(){const f=winterLeagueSeasonFixture();f.state.comps=f.state.comps.map(c=>({...c,status:'completed'}));return f}

test('written eight-week cancellation convention is automatic',()=>{
 for(const [available,expected] of [[8,6],[7,6],[6,5],[5,4],[4,3],[3,2],[2,1],[1,1],[0,0]])assert.equal(countingLimit(6,available,'retain-one-discard'),expected);
 assert.equal(countingLimit(8,8),8);
 assert.equal(countingLimit(0,8,'retain-one-discard'),8);
});

test('Winter League automatically selects the highest scores under the ten-week cancellation convention',()=>{
 const{league,state}=fixture();league.oomSettings={bestCount:8,cancellationPolicy:'retain-one-discard'};
 const originalCards=structuredClone(state.cards),originalWeekIds=state.comps.map(c=>c.id);
 for(const [cancelled,expected] of [[0,8],[1,8],[2,7],[3,6],[4,5],[5,4],[6,3],[7,2],[8,1]]){
  state.comps.forEach((c,i)=>{c.status=i<cancelled?'cancelled':'completed'});
  const result=winterLeagueTable(league,state);
  assert.equal(result.bestCount,expected);
  assert.equal(result.comps.length,10-cancelled);
  for(const team of result.table){
   const highest=team.weeks.filter(w=>Number.isFinite(w.points)&&!w.provisional).map(w=>w.points).sort((a,b)=>b-a).slice(0,expected);
   assert.deepEqual(team.counting.map(w=>w.points),highest);
   assert.equal(team.total,highest.reduce((a,b)=>a+b,0));
  }
 }
 assert.deepEqual(state.cards,originalCards);
 assert.deepEqual(state.comps.map(c=>c.id),originalWeekIds);
});

test('future weeks do not cause two scores to be dropped from seven played rounds',()=>{
 const{league,state}=fixture();league.oomSettings={bestCount:8,cancellationPolicy:'retain-one-discard'};
 const futureIds=new Set(state.comps.slice(7).map(c=>c.id));
 for(const c of state.comps.slice(7)){c.status='scheduled';c.starts='2099-01-01T08:00:00Z';c.ends='2099-01-02T18:00:00Z'}
 state.cards=state.cards.filter(card=>!futureIds.has(card.compId));
 const result=winterLeagueTable(league,state);
 assert.equal(result.bestCount,8);
 assert.ok(result.table.every(row=>row.counting.length===7));
});

test('automatic cancellation policy changes counting without changing handicap cuts',()=>{
 const{league,state}=fixture();state.comps[0].status='cancelled';state.comps[1].status='cancelled';
 const fixed=winterLeagueTable({...league,oomSettings:{bestCount:8}},state);
 const automatic=winterLeagueTable({...league,oomSettings:{bestCount:8,cancellationPolicy:'retain-one-discard'}},state);
 assert.equal(fixed.bestCount,8);assert.equal(automatic.bestCount,7);
 for(const team of automatic.table){const before=fixed.table.find(row=>row.id===team.id);assert.deepEqual(team.adjustments,before.adjustments);assert.equal(team.finalCut,before.finalCut)}
});
