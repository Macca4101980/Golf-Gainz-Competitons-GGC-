import test from 'node:test';
import assert from 'node:assert/strict';
import {bestEightFixture} from './fixtures/winter-league-best-eight.js';
import {leagueDisplayTable} from '../src/leagueDisplay.js';
import {winterLeagueTable} from '../src/winterLeague.js';
import {buildPublicLeagueLeaderboard} from '../src/publicLeaderboard.js';
import {buildPublicLeagueLeaderboard as packagedPublic} from '../supabase/functions/beta12-public-leaderboard/publicLeaderboard.js';
const phases=[
 ['before week 9 opens','2026-12-16T12:00:00Z',[['a',268],['b',267]],{a:[],b:[]}],
 ['week 9 provisional','2026-12-18T12:00:00Z',[['b',272],['a',268]],{a:['w9'],b:['w1']}],
 ['week 9 released','2026-12-18T18:00:00Z',[['b',278],['a',273]],{a:['w1'],b:['w1']}],
 ['week 10 provisional','2026-12-25T12:00:00Z',[['a',284],['b',278]],{a:['w1','w2'],b:['w1','w10']}],
 ['week 10 released','2026-12-25T18:00:00Z',[['a',292],['b',279]],{a:['w1','w2'],b:['w1','w2']}],
];
for(const [label,at,expected,dropped] of phases)test(label+' selects the right eight and reranks app and public tables',()=>{
 const {league,state}=bestEightFixture(),before=JSON.stringify(state),now=Date.parse(at);
 const app=leagueDisplayTable(league,state,now),publicRows=buildPublicLeagueLeaderboard(league,state,now);
 assert.deepEqual(app.table.map(r=>[r.id,r.total]),expected);
 for(const [i,t] of app.table.entries()){
  assert.equal(t.position,i+1);assert.equal(t.counting.length,8);
  const omitted=t.weeks.filter(w=>Number.isFinite(w.points)&&!t.countingIds.has(w.compId)).map(w=>w.compId);
  assert.deepEqual(omitted,dropped[t.id]);
 }
 assert.deepEqual(publicRows.rows.map(r=>[r.teamId,Number(r.result.split(' ')[0])]),expected);
 assert.deepEqual(publicRows.rows.map(r=>r.position),[1,2]);
 assert.deepEqual(packagedPublic(league,state,now),publicRows);
 assert.equal(JSON.stringify(state),before);
});
test('hidden holes cannot change provisional counting choices, positions or handicap cuts',()=>{
 for(const [week,at] of [[9,'2026-12-18T12:00:00Z'],[10,'2026-12-25T12:00:00Z']]){
 const {league,state}=bestEightFixture(),now=Date.parse(at),before=leagueDisplayTable(league,state,now),publicBefore=buildPublicLeagueLeaderboard(league,state,now);
 state.cards.filter(c=>c.compId==='w'+week).forEach(c=>c.gross.splice(15,3,1,9,1));
 assert.deepEqual(leagueDisplayTable(league,state,now),before);assert.deepEqual(buildPublicLeagueLeaderboard(league,state,now),publicBefore);
 }
});
test('visible score edits recalculate the eight while final-results totals remain withheld',()=>{
 const {league,state}=bestEightFixture(),now=Date.parse('2026-12-18T12:00:00Z');
 const original=leagueDisplayTable(league,state,now);assert.equal(original.table.find(t=>t.id==='a').countingIds.has('w9'),false);
 const card=state.cards.find(c=>c.compId==='w9'&&c.playerId==='a');card.gross.splice(0,15,...Array(15).fill(3));
 const changed=leagueDisplayTable(league,state,now);assert.equal(changed.table[0].id,'a');assert.equal(changed.table[0].total,283);assert.equal(changed.table[0].countingIds.has('w9'),true);assert.equal(changed.table[0].countingIds.has('w1'),false);
 assert.deepEqual(winterLeagueTable(league,state,new Date(now)).table.map(t=>[t.id,t.total]),[['a',268],['b',267]]);
});
for(const [label,other] of [['last three',[37,36,35,34,33,32,31,30]],['last two',[30,31,32,33,34,37,35,36]],['last one',[30,31,32,33,34,35,37,36]]])test('provisional equal totals use '+label+' counting rounds before alphabetical order',()=>{
 const {league,state,makeCard}=bestEightFixture();league.teams[0].name='Zulu';league.teams[1].name='Alpha';
 state.cards=state.cards.filter(c=>c.playerId!=='b'||!/^w[1-8]$/.test(c.compId));other.forEach((n,i)=>state.cards.push(makeCard('b',i+1,n)));
 for(const c of state.cards.filter(c=>['w9','w10'].includes(c.compId)))c.gross.fill(6);
 for(const at of ['2026-12-18T12:00:00Z','2026-12-25T18:00:00Z']){
 const now=Date.parse(at),result=leagueDisplayTable(league,state,now);assert.deepEqual(result.table.map(t=>[t.id,t.total]),[['a',268],['b',268]]);assert.deepEqual(buildPublicLeagueLeaderboard(league,state,now).rows.map(r=>r.teamId),['a','b']);
 }
});
