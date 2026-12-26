import test from 'node:test';
import assert from 'node:assert/strict';
import {eclecticLedger,startPaidDay} from '../src/eclecticMoney.js';
import {submitEclecticRound,eclecticBestGross} from '../src/eclectic.js';
import {buildPublicLeaderboard} from '../src/publicLeaderboard.js';

const days=Array.from({length:5},(_,i)=>({id:'d'+i,name:'Day '+(i+1),starts:'2026-12-'+(21+i)+'T06:00:00Z',ends:'2026-12-'+(21+i)+'T18:00:00Z'}));
const holes=Array.from({length:18},(_,i)=>({si:i+1,n:i+1,par:4}));
const c={id:'event',format:'eclectic',status:'scheduled',dailyEntryPence:300,roundSchedule:days,eclecticRounds:5,eclecticScoring:'gross',course:'course',tee:'Test',holesMode:'18',starts:days[0].starts,ends:days[4].ends};
const state={courses:[{id:'course',tees:[{name:'Test',rating:72,slope:113,holes}]}],players:['a','b','c'].map(id=>({id,name:id,hi:0}))};
const end=Date.parse(c.ends);
const blank=id=>({id,playerId:id,compId:c.id,gross:Array(18).fill(''),playingHandicap:0});
const card=(id,gross,ph=0)=>({...blank(id),playingHandicap:ph,eclecticStarts:['d0'],eclecticRounds:[{scheduleId:'d0',round:1,gross}]});
const ledger=(cards,extra={},now=end)=>eclecticLedger({...c,...extra},{...state,cards},now);
const scores=(front,back=front)=>[...Array(9).fill(front),...Array(9).fill(back)];

test('£3 per start, reopening and restarting cost nothing and an expired draft earns nothing',()=>{
 let a=blank('a');
 assert.throws(()=>startPaidDay(a,c,Date.parse(c.starts)-1));
 assert.throws(()=>startPaidDay(a,c,end));
 for(const [i,day] of days.entries()){
  const now=Date.parse(day.starts);
  a=startPaidDay(a,c,now);
  a=startPaidDay({...a,gross:scores(2)},c,now);
  assert.equal(ledger([a]).rows[0].due,300*(i+1));
  assert.equal(ledger([a]).rows[0].won,0);
  assert.deepEqual(eclecticBestGross(a,18),Array(18).fill(''));
 }
 assert.equal(ledger([a]).fund,1500);
 assert.equal(buildPublicLeaderboard(c,{...state,cards:[a]},end).rows.length,0);
});

test('skip Tuesday, count Monday and Wednesday once and allow a sweep on the final composite',t=>{
 const at=i=>Date.parse(days[i].starts);
 t.mock.timers.enable({apis:['Date'],now:at(0)});
 const play=(a,gross)=>submitEclecticRound({...startPaidDay(a,c),gross},c,holes.map((_,i)=>i));
 let a=play(blank('a'),scores(3,6));
 assert.throws(()=>startPaidDay(a,c));
 t.mock.timers.setTime(at(2));
 a=play(a,scores(6,3));
 assert.deepEqual(a.eclecticStarts,['d0','d2']);
 const b=card('b',scores(4));
 assert.equal(ledger([a,b],{},end-1).rows[0].won,0);
 const result=ledger([a,b]);
 assert.equal(result.fund,900);
 assert.equal(result.rows[0].due,600);
 assert.equal(result.rows[0].won,900);
 assert.deepEqual(result.prizes.map(p=>p.awards),Array(3).fill([{name:'a',amount:300}]));
 const settled=ledger([a,b],{dailyReceipts:{a:{days:['d0'],paidOut:900}}});
 assert.equal(settled.rows[0].balance,-300);
 assert.equal(ledger([a,b],{resultsEmbargo:{enabled:true,releaseAt:'2027-01-01'}}).rows[0].won,0);
});

test('gross ignores handicap, nett counts it per hole and incomplete nines cannot win',()=>{
 const a=card('a',scores(4)),b=card('b',scores(5),36),d=card('c',scores(2,0));
 assert.deepEqual(ledger([a,b,d]).prizes.map(p=>p.awards[0].name),['c','a','a']);
 assert.deepEqual(ledger([a,b,d],{eclecticScoring:'nett'}).prizes.map(p=>p.awards[0].name),['c','b','b']);
 assert.equal(ledger([a],{dailyEntryPence:undefined}),null);
});
test('tied prizes conserve every penny even with uneven starts',()=>{
 const cards=state.players.map(p=>card(p.id,scores(4)));
 cards[0].eclecticStarts.push('d1');
 const result=ledger(cards);
 assert.deepEqual(result.prizes[0].awards.map(a=>a.amount),[134,133,133]);
 assert.equal(result.rows.reduce((total,r)=>total+r.won,0),result.fund);
});

import {entryDay,checkEntryDays,savedUkTime} from '../src/eclecticEntrySchedule.js';
test('paid days use UK time and cannot move a started round',()=>{
 assert.equal(entryDay(0,'2026-07-01').starts,'2026-07-01T05:00:00.000Z');
 assert.equal(entryDay(0,'2026-12-21').starts,'2026-12-21T06:00:00.000Z');
 assert.throws(()=>savedUkTime('2026-10-25T01:30'));
 assert.throws(()=>checkEntryDays([days[0],days[0]]));
 assert.throws(()=>checkEntryDays(days.slice(1),days,end));
});

import {eclecticMoneySettings,validateEclecticMoney,splitPennies} from '../src/eclecticMoneySettings.js';
import {renamedScheduleDay} from '../src/roundSchedule.js';
const config=(pots,extra={})=>({...eclecticMoneySettings(c),...extra,pots:Object.fromEntries(['front9','back9','overall'].map((key,i)=>[key,{pence:pots[i],places:[100,0,0]}]))});
test('custom fees, disabled pots, places and receipts use the configured pennies',()=>{
 const settings=config([0,0,501]);settings.pots.overall.places=[60,30,10];
 validateEclecticMoney(501,settings);
 const cards=[card('a',scores(3)),card('b',scores(4)),card('c',scores(5))];
 const result=ledger(cards,{dailyEntryPence:501,eclecticMoney:settings,dailyReceipts:{a:{days:['d0']}}});
 assert.equal(result.fund,1503);
 assert.equal(result.rows[0].paid,501);assert.equal(result.rows[0].due,0);
 assert.equal(result.prizes.length,1);
 assert.deepEqual(result.prizes[0].awards.map(a=>a.amount),[902,451,150]);
 assert.equal(result.rows.reduce((n,r)=>n+r.won,0),1503);
 const few=ledger(cards.slice(0,2),{dailyEntryPence:501,eclecticMoney:settings});
 assert.deepEqual(few.prizes[0].awards.map(a=>a.amount),[668,334]);
});
test('tied paid places pool their prizes; ties beyond the paid places share the last prize',()=>{
 const settings=config([0,0,300]);settings.pots.overall.places=[60,30,10];
 const result=ledger([card('a',scores(3)),card('b',scores(3)),card('c',scores(4))],{eclecticMoney:settings});
 assert.deepEqual(result.prizes[0].awards.map(a=>a.amount),[405,405,90]);
 settings.pots.overall.places=[100,0,0];
 assert.deepEqual(ledger([card('a',scores(3)),card('b',scores(3)),card('c',scores(4))],{eclecticMoney:settings}).prizes[0].awards.map(a=>a.amount),[450,450]);
});
test('one category per golfer pays largest pot first and passes remaining categories down',()=>{
 const settings=config([50,50,200],{allowMultiple:false});
 const result=ledger([card('a',scores(3)),card('b',scores(4)),card('c',scores(5))],{eclecticMoney:settings});
 assert.deepEqual(result.prizes.map(p=>p.awards[0].name),['b','c','a']);
 assert.equal(result.rows.reduce((n,r)=>n+r.won,0),900);
});
test('category countback breaks a tied aggregate; identical holes still share',()=>{
 const settings=config([0,0,300],{ties:'countback'});
 const result=ledger([card('a',scores(3,5)),card('b',scores(5,3)),card('c',scores(6))],{eclecticMoney:settings});
 assert.deepEqual(result.prizes[0].awards,[{name:'b',amount:900}]);
 assert.equal(ledger([card('a',scores(4)),card('b',scores(4))],{eclecticMoney:settings}).prizes[0].awards.length,2);
});
test('reject invalid fees, missing allocations, discontinuous places and percentages',()=>{
 for(const fee of [0,-1,3.5,100001,NaN])assert.throws(()=>validateEclecticMoney(fee,config([100,100,100])));
 assert.throws(()=>validateEclecticMoney(301,config([100,100,100])));
 const bad=config([100,100,100]);bad.pots.overall.places=[50,0,50];assert.throws(()=>validateEclecticMoney(300,bad));
 bad.pots.overall.places=[50,20,20];assert.throws(()=>validateEclecticMoney(300,bad));
 assert.deepEqual(splitPennies(1,[60,30,10]),[1,0,0]);
});
test('changing the date updates a generated day name and preserves a custom name',()=>{
 assert.equal(renamedScheduleDay({name:'Day 1 — 28 December'},0,'2026-12-21T06:00:00Z',true),'Day 1 — 21 December');
 assert.equal(renamedScheduleDay({name:'Christmas opener'},0,'2026-12-21T06:00:00Z',true),'Christmas opener');
});

import {reconcileCompetitionEdit} from '../src/competitionEdit.js';
test('an older schedule form preserves newly refreshed money settings',()=>{
 const baseline={...c,fee:3,eclecticMoney:config([100,100,100])};
 const remote={...baseline,fee:5.01,dailyEntryPence:501,eclecticMoney:config([100,100,301])};
 const draft={...baseline,roundSchedule:days.map((day,i)=>i?day:{...day,ends:'2026-12-21T17:40Z'}),updatedAt:'2026-12-20T09:00Z'};
 const result=reconcileCompetitionEdit(baseline,draft,remote);
 assert.deepEqual(result.conflicts,[]);assert.equal(result.merged.dailyEntryPence,501);
 assert.deepEqual(result.merged.eclecticMoney,remote.eclecticMoney);
 assert.equal(result.merged.roundSchedule[0].ends,draft.roundSchedule[0].ends);
 const conflicting={...draft,fee:4,dailyEntryPence:400,eclecticMoney:config([100,100,200])};
 assert.ok(reconcileCompetitionEdit(baseline,conflicting,remote).conflicts.includes('eclecticMoney'));
});
test('paid daily Eclectic running costs are included in gross receipts but not prize pots',()=>{
 const a=card('a',scores(4));const result=ledger([a],{fee:15,dailyEntryPence:300,runningCostPence:1200,dailyReceipts:{a:{days:['d0']}}});
 assert.equal(result.rows[0].entryPence,1500);assert.equal(result.rows[0].paid,1500);assert.equal(result.rows[0].due,0);assert.equal(result.fund,300);assert.equal(result.runningCosts,1200);assert.equal(result.rows[0].won,300);
});
