import test from 'node:test';
import assert from 'node:assert/strict';
import {scoreCard} from '../src/scoring.js';
import {prepareEclecticDay,submitEclecticRound} from '../src/eclectic.js';
import {reconcileRecord,changedFields} from '../src/editProtection.js';
const schedule=[1,2].map(n=>({id:`d${n}`,name:`Day ${n}`,starts:`2026-12-${20+n}T06:00:00Z`,ends:`2026-12-${20+n}T18:00:00Z`}));
const holes=Array.from({length:18},(_,i)=>({n:i+1,par:4,si:i+1}));
const state={players:[{id:'p',name:'Golfer',hi:18}],courses:[{id:'c',tees:[{name:'Green',rating:72,slope:113,holes}]}]};
for(const mode of ['gross','nett'])for(const ph of [0,10,-2])test(`${mode} Eclectic: submit, reopen, improve best holes with PH ${ph}`,()=>{
 const c={id:'event',course:'c',tee:'Green',format:'eclectic',eclecticScoring:mode==='gross'?'gross':'net',roundSchedule:schedule,eclecticRounds:2};
 let card={compId:'event',playerId:'p',playingHandicap:ph,gross:Array(18).fill('')};
 card=prepareEclecticDay(card,c,'2026-12-21T12:00:00Z');card.gross=Array(18).fill(5);card=submitEclecticRound(card,c,holes.map((_,i)=>i),{submittedAt:'2026-12-21T12:00:00Z'});
 card=JSON.parse(JSON.stringify(card));card=prepareEclecticDay(card,c,'2026-12-22T12:00:00Z');card.gross=Array.from({length:18},(_,i)=>i<9?4:6);card=submitEclecticRound(card,c,holes.map((_,i)=>i),{submittedAt:'2026-12-22T12:00:00Z'});
 const result=scoreCard(JSON.parse(JSON.stringify(card)),c,state);
 assert.equal(result.gross,81);assert.equal(result.net,mode==='gross'?81:81-ph);assert.equal(result.complete,18);assert.ok(card.submitted);assert.deepEqual(card.eclecticRounds[0].gross,Array(18).fill(5));
});
test('independent day edits merge and same-day field disagreements remain conflicts',()=>{
 const baseline={format:'eclectic',roundSchedule:structuredClone(schedule)},local=structuredClone(baseline),remote=structuredClone(baseline);
 local.roundSchedule[0].name='Opening day';remote.roundSchedule[1].ends='2026-12-22T17:30:00Z';
 let result=reconcileRecord({baseline,local,remote,dirtyFields:changedFields(baseline,local)});
 assert.deepEqual(result.conflicts,[]);assert.equal(result.merged.roundSchedule[0].name,'Opening day');assert.equal(result.merged.roundSchedule[1].ends,remote.roundSchedule[1].ends);
 remote.roundSchedule[0].name='Other name';result=reconcileRecord({baseline,local,remote,dirtyFields:['roundSchedule']});assert.ok(result.conflicts.length);
});
