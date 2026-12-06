import test from 'node:test';
import assert from 'node:assert/strict';
import {leagueCountingView} from '../src/countingView.js';
import {leagueDisplayTable} from '../src/leagueDisplay.js';
import {winterLeagueSeasonFixture} from './fixtures/winter-league-season.js';
import {historicalSwindleTables} from '../src/historicalSwindle.js';

function fixture(){const f=winterLeagueSeasonFixture();f.state.comps=f.state.comps.map(c=>({...c,status:'completed'}));return f}

test('best and all-round views recalculate counting rounds and leave the saved league intact',()=>{
 const{league,state}=fixture(),before=structuredClone({league,state});
 const best=leagueCountingView(league,state),all=leagueCountingView(league,state,true);
 assert.equal(best.title,'Best 8 of 10');assert.equal(all.title,'All 10 rounds');
 const normal=leagueDisplayTable(league,state),bestTable=leagueDisplayTable(best.league,state),allTable=leagueDisplayTable(all.league,state);
 assert.deepEqual(bestTable.table,normal.table);
 assert.equal(bestTable.bestCount,8);assert.equal(allTable.bestCount,10);
 assert.ok(bestTable.table.every(row=>row.counting.length===8));
 assert.ok(allTable.table.every(row=>row.counting.length===10));
 for(const row of allTable.table){const official=normal.table.find(r=>r.id===row.id);assert.equal(row.finalCut,official.finalCut);assert.deepEqual(row.adjustments,official.adjustments)}
 assert.deepEqual({league,state},before);
});

test('cancelled and deleted rounds reduce available rounds and cap the counting selection',()=>{
 const{league,state}=fixture();state.comps[0].status='cancelled';
 let view=leagueCountingView(league,state);assert.equal(view.available,9);assert.equal(view.best,8);assert.equal(view.title,'Best 8 of 9');
 state.comps[1].status='cancelled';state.comps[2].status='deleted';
 view=leagueCountingView(league,state);assert.equal(view.available,7);assert.equal(view.best,7);assert.equal(view.hasChoice,false);assert.equal(view.title,'All 7 rounds');
 state.comps[0].status='completed';assert.equal(leagueCountingView(league,state).available,8);
});

test('all-round season settings and zero rounds do not present an identical second choice',()=>{
 const league={id:'l',oomSettings:{bestCount:0}},state={comps:[{id:'one',leagueId:'l'}]};
 assert.equal(leagueCountingView(league,state).hasChoice,false);
 assert.equal(leagueCountingView(league,state).title,'All 1 round');
 assert.equal(leagueCountingView(league,{comps:[]}).title,'All 0 rounds');
});

test('archived standings recalculate all scores without changing historical eligibility or source',()=>{
 const league={id:'l',historicalSwindle:{schemaVersion:1,bestCount:2},memberIds:['p']};
 const state={players:[{id:'p',name:'Player'}],comps:[30,20,10].map((points,i)=>({id:'r'+i,leagueId:'l',status:'completed',historicalSwindle:{rows:[{playerId:'p',front:points/2,back:points/2}]}}))};
 const best=historicalSwindleTables(leagueCountingView(league,state).league,state);
 const all=historicalSwindleTables(leagueCountingView(league,state,true).league,state);
 assert.equal(best.tables.overall[0].total,50);assert.equal(all.tables.overall[0].total,60);
 assert.equal(league.historicalSwindle.bestCount,2);
});

test('an in-progress best-eight season keeps its configured convention before eight results exist',()=>{
 const{league,state}=fixture();
 for(const comp of state.comps.slice(7)){
  comp.status='scheduled';comp.starts='2099-01-01T08:00:00Z';comp.ends='2099-01-02T18:00:00Z';
 }
 const futureIds=new Set(state.comps.slice(7).map(c=>c.id));state.cards=state.cards.filter(card=>!futureIds.has(card.compId));
 const view=leagueCountingView(league,state),table=leagueDisplayTable(view.league,state);
 assert.equal(view.title,'Best 8 of 10');assert.equal(table.bestCount,8);
 assert.ok(table.table.every(row=>row.counting.length===7));
});

test('best/all views respect the configured counting limit for a lower-wins season',async()=>{
 const {seasonStandings}=await import('../src/seasonCompetition.js');
 const holes=Array.from({length:18},(_,i)=>({n:i+1,par:4,si:i+1}));
 const league={id:'medal',seasonRules:{scoring:'aggregate-gross',bestCount:2},oomSettings:{bestCount:2}};
 const state={players:[{id:'p',name:'Player',hi:0}],comps:[0,1,2].map(i=>({id:'r'+i,leagueId:league.id,status:'completed',format:'gross-stroke',holesMode:'18',handicapAllowance:0,courseSnapshot:{name:'QA',tee:{name:'Green',slope:113,rating:72,holes}}})),cards:[4,5,6].map((score,i)=>({id:'c'+i,compId:'r'+i,playerId:'p',playingHandicap:0,gross:Array(18).fill(score),submitted:true}))};
 assert.equal(seasonStandings(leagueCountingView(league,state).league,state).rows[0].total,162);
 assert.equal(seasonStandings(leagueCountingView(league,state,true).league,state).rows[0].total,270);
 assert.equal(league.oomSettings.bestCount,2);
});

test('roll-up views change only the counting limit and preserve cut and money settings',()=>{
 const league={id:'rollup',builderTemplateId:'swindle-rollup',swindleRules:{bestCount:2,winnerCut:3},swindleMoneyDefaults:{entryPence:700},oomSettings:{bestCount:2}};
 const state={comps:[0,1,2].map(i=>({id:'r'+i,leagueId:league.id,status:'completed'}))};
 const before=structuredClone(league),view=leagueCountingView(league,state,true);
 assert.equal(view.league.swindleRules.bestCount,3);
 assert.equal(view.league.swindleRules.winnerCut,3);
 assert.equal(view.league.swindleMoneyDefaults.entryPence,700);
 assert.deepEqual(league,before);
});

test('switching views changes positions when dropped rounds change the standings',()=>{
 const league={id:'l',historicalSwindle:{schemaVersion:1,bestCount:1},memberIds:['a','b']};
 const state={players:[{id:'a',name:'A'},{id:'b',name:'B'}],comps:[0,1,2].map(i=>({id:'r'+i,leagueId:'l',status:'completed',historicalSwindle:{rows:[{playerId:'a',front:i===0?25:0,back:i===0?25:0},{playerId:'b',front:10,back:10}]}}))};
 const best=historicalSwindleTables(leagueCountingView(league,state).league,state);
 const all=historicalSwindleTables(leagueCountingView(league,state,true).league,state);
 assert.equal(best.tables.overall[0].playerId,'a');
 assert.equal(all.tables.overall[0].playerId,'b');
 assert.equal(best.tables.overall[0].countingCompetitionIds.length,1);
 assert.equal(all.tables.overall[0].countingCompetitionIds.length,3);
});

test('the written eight-week club cancellation convention is explicit and reusable',async()=>{
 const {countingLimit}=await import('../src/countingRules.js');
 for(const [available,expected] of [[8,6],[7,6],[6,5],[5,4],[4,3],[3,2],[2,1],[1,1],[0,0]])assert.equal(countingLimit(6,available,'retain-one-discard'),expected);
 assert.equal(countingLimit(8,8),8); // Other fixed-limit leagues retain their rule.
 assert.equal(countingLimit(0,8,'retain-one-discard'),8); // Explicit all rounds.
});

test('this season adapts the written convention to its saved best-eight limit',()=>{
 const{league,state}=fixture();league.oomSettings={bestCount:8,cancellationPolicy:'retain-one-discard'};
 for(const [cancelled,expected] of [[0,8],[1,8],[2,7],[3,6],[4,5],[5,4],[6,3],[7,2],[8,1]]){
  state.comps.forEach((c,i)=>{c.status=i<cancelled?'cancelled':'completed'});
  const best=leagueCountingView(league,state),all=leagueCountingView(league,state,true);
  assert.equal(best.best,expected);assert.equal(best.available,10-cancelled);
  const normal=leagueDisplayTable(league,state),view=leagueDisplayTable(best.league,state),allTable=leagueDisplayTable(all.league,state);
  assert.equal(normal.bestCount,expected);assert.equal(view.bestCount,expected);assert.equal(allTable.bestCount,10-cancelled);
  assert.deepEqual(normal.table,view.table);
  for(const row of allTable.table){const official=normal.table.find(r=>r.id===row.id);assert.equal(row.finalCut,official.finalCut);assert.deepEqual(row.adjustments,official.adjustments)}
 }
});
