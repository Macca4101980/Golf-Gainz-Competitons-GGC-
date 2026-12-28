import test from 'node:test';
import assert from 'node:assert/strict';
import {groupDisplayLeaderboard,groupDisplayResult,groupLeaderboard,groupScore,scrambleHoleAllowance} from '../src/groupScoring.js';
import {projectLeaderboard} from '../src/leaderboardVisibility.js';
import {planRecordChanges} from '../src/recordChanges.js';

const si=[6,8,12,2,18,10,4,16,14,7,11,1,17,5,3,9,13,15];
const pars=[4,3,5,4,3,5,4,4,4,4,5,5,3,4,4,3,4,4];
const holes=si.map((si,i)=>({n:i+1,si,par:pars[i]}));
const ids=[['a','b','c'],['d','e','f','g'],['h','i','j','k'],['l','m','n','o'],['p','q','r','s'],['t','u','v','w']];
const handicaps=[3.4,4.7,6.55,4.75,4.8,5.75];
function fixture(){
 const c={id:'texmas',format:'scramble',holesMode:'18',course:'northampton',tee:'Green',scrambleRanking:'decimal',courseSnapshot:{id:'northampton',tee:{name:'Green',rating:68.7,slope:125,holes}},roundGroups:ids.map((playerIds,i)=>({id:'g'+(i+1),playerIds,teamPlayingHandicap:handicaps[i],teamGross:Array(18).fill(''),selectedDrivePlayerIds:Array(18).fill('')}))};
 const state={comps:[c],players:ids.flat().map(id=>({id,name:id,hi:10})),cards:[],courses:[]};return {c,state};
}
test('today: 4 on SI7 hole 10 for 4.7 handicap is E, not -0.7; no mutation or planned saves',()=>{
 const {c,state}=fixture();c.roundGroups[1].teamGross[9]=4;
 const baseline=structuredClone(state),rows=groupDisplayLeaderboard(c,state);
 assert.equal(rows.length,1);assert.equal(rows[0].groupId,'g2');assert.equal(rows[0].liveNetToPar,0);assert.equal(groupDisplayResult(rows[0]),'E');
 assert.equal(groupScore(c.roundGroups[1],c,state).net,-0.7);
 assert.deepEqual(state,baseline);assert.deepEqual(planRecordChanges(baseline,state),[]);
});
test('live ranking compares nett to par, not total strokes or holes played; mixed 3/4-player teams',()=>{
 const {c,state}=fixture();c.roundGroups[0].teamGross[13]=3; // SI5, no shot, -1
 c.roundGroups[1].teamGross[13]=4; // SI5, 0.7 shot, -0.7
 c.roundGroups[2].teamGross[9]=4;c.roundGroups[2].teamGross[1]=3; // SI7 receives 0.6, SI8 receives none
 c.roundGroups[3].teamGross[11]=5; // SI1, -1
 c.roundGroups[4].teamGross[9]=5; // +1
 c.roundGroups[5].teamGross[13]=4; // SI5, -1
 const rows=groupDisplayLeaderboard(c,state);
 assert.deepEqual(rows.map(r=>[r.groupId,r.liveNetToPar]),[['g1',-1],['g4',-1],['g6',-1],['g2',-0.7],['g3',-0.6],['g5',1]]);
 assert.equal(groupDisplayResult(rows.at(-1)),'+1');
});
test('embargoed holes never contribute even if entered; remaining SI allocation stays fixed',()=>{
 const {c,state}=fixture();c.roundGroups[1].teamGross[13]=4;c.roundGroups[1].teamGross[16]=1;
 const before=structuredClone(state),p=projectLeaderboard(c,state,15);
 const [row]=groupDisplayLeaderboard(p.competition,p.state);
 assert.equal(row.complete,1);assert.equal(row.liveNetToPar,-0.7);assert.deepEqual(state,before);
});
test('final ranking, decimal nett and countback remain byte-for-byte identical for all six teams',()=>{
 const {c,state}=fixture();for(const g of c.roundGroups)g.teamGross=pars.slice();
 assert.deepEqual(groupDisplayLeaderboard(c,state),groupLeaderboard(c,state));
 const [first]=groupDisplayLeaderboard(c,state,{final:true});
 assert.equal(first.rankValue,65.4);assert.equal(groupDisplayResult(first),'65.4 net');
});
test('completed group and underway team compare like-for-like until all finish',()=>{
 const {c,state}=fixture();c.roundGroups[0].teamGross=pars.slice();c.roundGroups[1].teamGross[9]=4;
 const rows=groupDisplayLeaderboard(c,state);
 assert.equal(rows[0].liveNetToPar,-3.4);assert.equal(rows[1].liveNetToPar,0);
});
test('decimal handicap allocation reconciles for positive, plus and multi-stroke handicaps',()=>{
 for(const h of [0,3.4,4.7,6.6,18.7,36.2,-2.5,-20.3])for(const n of [9,18]){
  const sum=Array.from({length:n},(_,i)=>scrambleHoleAllowance(h,i+1,n)).reduce((a,b)=>a+b,0);
  assert.equal(Math.round(sum*10)/10,h);
 }
 assert.equal(scrambleHoleAllowance(4.7,5,18),0.7);assert.equal(scrambleHoleAllowance(4.7,7,18),0);assert.equal(scrambleHoleAllowance(-2.5,16,18),-0.5);
});
test('nine-hole and non-scramble results preserve existing final total',()=>{
 const {c,state}=fixture();c.holesMode='back9';c.roundGroups[0].teamPlayingHandicap=2.4;
 c.roundGroups[0].teamGross[9]=4;c.roundGroups[0].teamGross[11]=5;
 assert.equal(groupDisplayLeaderboard(c,state)[0].liveNetToPar,-1);
 const non={...c,format:'foursomes'};
 assert.deepEqual(groupDisplayLeaderboard(non,state),groupLeaderboard(non,state));
});

test('shared link matches private live ranking for the six teams, no scorecard writes',async()=>{
 const {buildPublicLeaderboard}=await import('../src/publicLeaderboard.js');
 const edge=await import('../supabase/functions/beta12-public-leaderboard/publicLeaderboard.js');
 const {c,state}=fixture();
 c.roundGroups[0].teamGross[13]=3;c.roundGroups[1].teamGross[9]=4;
 c.roundGroups[2].teamGross[0]=4;c.roundGroups[3].teamGross[11]=5;
 c.roundGroups[4].teamGross[9]=5;c.roundGroups[5].teamGross[13]=4;
 const baseline=structuredClone(state),rows=groupDisplayLeaderboard(c,state);
 const share=buildPublicLeaderboard(c,state);
 assert.deepEqual(share.rows.map(r=>[r.memberIds,r.result,r.complete]),rows.map(r=>[r.playerIds,groupDisplayResult(r)+' nett to par',r.complete]));
 assert.deepEqual(edge.buildPublicLeaderboard(c,state),share);
 assert.deepEqual(state,baseline);assert.deepEqual(planRecordChanges(baseline,state),[]);
});
test('shared link preserves provisional hidden scores and switches to exact final nett after release',async()=>{
 const {buildPublicLeaderboard}=await import('../src/publicLeaderboard.js');
 const edge=await import('../supabase/functions/beta12-public-leaderboard/publicLeaderboard.js');
 const {c,state}=fixture();c.status='completed';
 c.resultsEmbargo={enabled:true,releaseAt:'2026-12-28T18:00:00Z',visibleThroughHole:15};
 for(const g of c.roundGroups)g.teamGross=pars.slice();
 const at=Date.parse('2026-12-28T13:00:00Z'),released=Date.parse('2026-12-28T18:00:00Z');
 const provisional=buildPublicLeaderboard(c,state,at);assert.equal(provisional.visibleThrough,15);
 const masked=projectLeaderboard(c,state,15);
 assert.deepEqual(provisional.rows.map(r=>[r.memberIds,r.result,r.complete]),groupDisplayLeaderboard(masked.competition,masked.state).map(r=>[r.playerIds,groupDisplayResult(r)+' nett to par',r.complete]));
 c.roundGroups[0].teamGross[17]=1;assert.deepEqual(buildPublicLeaderboard(c,state,at),provisional);
 const final=buildPublicLeaderboard(c,state,released);assert.deepEqual(final.rows.map(r=>[r.memberIds,r.result]),groupLeaderboard(c,state).map(r=>[r.playerIds,r.net+' net']));
 assert.deepEqual(edge.buildPublicLeaderboard(c,state,released),final);
});

test('custom embargo shows holes 1–6 and 10–18 in round totals and chat without changing scores',async()=>{
 const {buildRoundTotals}=await import('../src/roundTotals.js');
 const {chatScorecardEntries}=await import('../src/chatScorecards.js');
 const {leaderboardHoleVisibility}=await import('../src/leaderboardVisibility.js');
 const {c,state}=fixture();
 const now=Date.parse('2026-12-28T15:00:00Z');
 Object.assign(c,{societyId:'xmas',name:'Te-Xmas',status:'live',resultsEmbargo:{enabled:true,releaseAt:'9999-12-31T23:59:59.000Z',visibleThroughHole:6,hiddenHoles:[7,8,9]}});
 Object.assign(c.roundGroups[0],{teamGross:pars.slice(),submitted:true,submittedAt:new Date(now-1000).toISOString()});
 const baseline=structuredClone(state);
 const expected=[1,2,3,4,5,6,10,11,12,13,14,15,16,17,18];
 assert.equal(leaderboardHoleVisibility(c,now).visibleThrough,18);
 const totals=buildRoundTotals(c,state,ids[0],now);
 assert.deepEqual(totals.windows[0].indexes.map(i=>i+1),expected);
 assert.equal(totals.teams[0].scores[0].entered,15);
 assert.equal(totals.teams[0].scores[1].entered,18);
 const entries=chatScorecardEntries({now,comps:[c],cards:[]},state,'xmas');
 assert.equal(entries.length,1);
 assert.deepEqual(entries[0].holes.map(h=>h.number),expected);
 assert.match(entries[0].title,/nett to par/);
 assert.match(entries[0].body,/7, 8, 9 hidden/);
 assert.deepEqual(state,baseline);
 assert.deepEqual(planRecordChanges(baseline,state),[]);
 c.roundGroups[0].teamGross.splice(6,3,1,1,1);
 assert.deepEqual(chatScorecardEntries({now,comps:[c],cards:[]},state,'xmas'),entries);
});
