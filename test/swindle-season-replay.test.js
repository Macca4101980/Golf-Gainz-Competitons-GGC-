import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {replaySwindleWorkbook} from '../src/swindleVerification.js';
import {swindleHistory,swindleMoneyLedger,swindleStandings,swindleTransaction} from '../src/swindle.js';
import {holeStrokes} from '../src/scoring.js';
import {SWINDLE_DEFAULTS} from '../src/swindleRules.js';
import {seasonRules} from '../src/seasonCompetition.js';
const workbook=process.env.SWINDLE_WORKBOOK_FIXTURE?JSON.parse(readFileSync(process.env.SWINDLE_WORKBOOK_FIXTURE)):null;

test('private workbook replays every week and every intermediate table after save/reopen', {skip:!workbook},()=>{
 const replay=replaySwindleWorkbook(workbook);
 assert.equal(replay.weeks,workbook.weekFinance.length);
 assert.equal(replay.standingsChecks,replay.weeks*workbook.players.length*3);
 assert.equal(replay.financeChecks,replay.weeks*4);
 assert.equal(replay.differences.filter(d=>d.playerId).length,0);
 // Incorrect source headcounts are reported, not silently repaired or reused
 // as verification of the independently counted attendance.
 assert.ok(replay.differences.every(d=>d.field==='players'));
 for(const field of Object.keys(replay.running))assert.equal(replay.running[field],workbook.funds[field]);
 const f=workbook.funds;
 assert.equal(replay.running.celebrationPence-f.charityExpensePence-f.prizeExpensePence,f.remainingPence);
});

// This is a model simulation, not reconstructed historical scorecards.
// Complete recorded front/back totals drive synthetic hole layouts. The
// workbook cannot establish real countback, handicaps, or per-hole blob fines.
function syntheticGross(front,back,ph){
 return [front,back].flatMap((total,nine)=>Array.from({length:9},(_,i)=>{
  const points=Math.floor(total/9)+(i<total%9?1:0);
  const gross=6+holeStrokes(ph,nine*9+i+1)-points;
  assert.ok(gross>=1,'Synthetic hole must have a valid gross score');return gross;
 }));
}
function independentBest(rows,playerId,key){return rows.filter(r=>r.playerId===playerId&&!r.guest).map(r=>r[key]).sort((a,b)=>b-a).slice(0,8).reduce((n,v)=>n+v,0)}

test('complete season model runs recorded nine totals through cards, prizes, carryover, funds and result corrections', {skip:!workbook},()=>{
 const members=workbook.players.map(p=>p.playerId),holes=Array.from({length:18},(_,i)=>({n:i+1,si:i+1,par:4}));
 const league={id:'simulation',societyId:'qa',builderTemplateId:'swindle-rollup',format:'stableford',memberIds:members,seasonRules:seasonRules('swindle-rollup'),swindleRules:{...SWINDLE_DEFAULTS},startingHandicaps:Object.fromEntries(members.map(id=>[id,0])),swindleTransactionsById:{}};
 let state={players:members.map(id=>({id,name:id,hi:0})),leagues:[league],comps:[],cards:[],societies:[{id:'qa',ownerId:members[0],members}]};
 const weeks=[...new Set(workbook.players.flatMap(p=>p.events.map(e=>e.competitionId)))].sort(),reference=[],startingProfiles=structuredClone(state.players);
 let omittedIncomplete=0,simulatedAdjudications=0,priorOffsets={};
 for(const [index,id] of weeks.entries()){
  const source=workbook.players.flatMap(p=>p.events.filter(e=>e.competitionId===id).map(e=>({...e,playerId:p.playerId})));
  const complete=source.filter(e=>Number.isFinite(e.front)&&Number.isFinite(e.back));omittedIncomplete+=source.length-complete.length;
  // Guest visits are deliberate synthetic scenarios, never inferred identities.
  const guestIds=index%2===0?[complete.at(-1).playerId]:[];
  const c={id,leagueId:league.id,societyId:'qa',name:id,starts:new Date(Date.UTC(2025,0,index+1)).toISOString(),status:'completed',format:'stableford',holesMode:'18',entries:complete.map(r=>r.playerId),swindlePlayerIds:complete.map(r=>r.playerId),swindleGuestIds:guestIds,courseSnapshot:{tee:{name:'Synthetic',rating:72,slope:113,holes}},swindleDecisions:{}};
  state={...state,comps:[...state.comps,c],cards:[...state.cards,...complete.map(row=>{
   const guest=guestIds.includes(row.playerId),ph=guest?-3:priorOffsets[row.playerId]||0;
   reference.push({...row,competitionId:id,guest,overall:row.front+row.back});
   return {id:id+row.playerId,compId:id,playerId:row.playerId,playingHandicap:ph,courseHandicap:0,handicapIndexUsed:0,gross:syntheticGross(row.front,row.back,ph),submitted:true};
  })]};
  let history;
  for(let attempt=0;attempt<6;attempt++){
   history=swindleHistory(league,state);const current=history.events.at(-1);
   if(!current.pending.length)break;
   for(const tie of current.pending){c.swindleDecisions[tie.category]=tie.candidates[0];simulatedAdjudications++;}
  }
  const event=history.events.at(-1);assert.ok(event.active,`${id} must settle`);
  assert.equal(event.rows.length,complete.length);
  assert.equal(new Set(event.awards.map(a=>a.playerId)).size,event.awards.length);
  assert.equal(event.awards.reduce((n,a)=>n+a.amountPence,0)+event.unawardedPence,event.potPence);
  for(const row of complete){const actual=event.rows.find(r=>r.playerId===row.playerId);assert.equal(actual.front,row.front);assert.equal(actual.back,row.back);assert.equal(actual.overall,row.front+row.back)}
  for(const adjustment of event.adjustments){
   const prize=event.awards.find(a=>a.playerId===adjustment.playerId);
   if(prize)assert.ok(adjustment.adjustment<0);
   if(guestIds.includes(adjustment.playerId))assert.equal(event.after[adjustment.playerId]||0,event.before[adjustment.playerId]||0);
  }
  priorOffsets={...history.offsets};
  const money=swindleMoneyLedger(league,state),firstVisit=new Set(reference.filter(r=>r.competitionId<id).map(r=>r.playerId));
  for(const row of complete){const charge=money.charges.find(ch=>ch.competitionId===id&&ch.playerId===row.playerId);assert.equal(charge.first,!firstVisit.has(row.playerId));assert.equal(charge.amountPence,(charge.first?1500:700)+charge.blobs*50)}
  const charges=money.charges.reduce((n,c)=>n+c.amountPence,0),funds=Object.values(money.funds).reduce((n,v)=>n+v,0),prizes=money.prizes.reduce((n,p)=>n+p.amountPence,0);
  assert.equal(charges,funds+prizes+money.events.filter(e=>e.active).reduce((n,e)=>n+e.unawardedPence,0));
  const table=swindleStandings(league,state);
  for(const key of ['front','back','overall'])for(const row of table.tables[key])assert.equal(row.total,independentBest(reference,row.playerId,key));
  // Persist/reopen the entire evolving season, including adjudications and PH.
  state=JSON.parse(JSON.stringify(state));
  assert.deepEqual(swindleHistory(state.leagues[0],state).offsets,priorOffsets);
 }
 assert.equal(swindleHistory(league,state).events.filter(e=>e.active).length,weeks.length);
 assert.deepEqual(state.players,startingProfiles);
 assert.ok(omittedIncomplete>0,'Incomplete source rows must be acknowledged');
 assert.ok(simulatedAdjudications>0,'Countback adjudication must be exercised');
 const paid=swindleMoneyLedger(league,state).prizes[0];
 const payment=swindleTransaction({id:'payment',type:'payment',playerId:paid.playerId,amountPence:paid.amountPence,description:'Synthetic test payment',recordedBy:members[0]});
 state.leagues[0].swindleTransactionsById={payment};
 const snapshot=structuredClone(state.cards);
 const last=state.comps.at(-1),correction=state.cards.find(c=>c.compId===last.id);correction.gross[0]+=1;
 const corrected=swindleMoneyLedger(state.leagues[0],state);
 assert.deepEqual(state.leagues[0].swindleTransactionsById.payment,payment);
 assert.equal(corrected.paidPence,payment.amountPence);
 assert.deepEqual(state.cards.filter(c=>c.compId!==last.id),snapshot.filter(c=>c.compId!==last.id));
});
