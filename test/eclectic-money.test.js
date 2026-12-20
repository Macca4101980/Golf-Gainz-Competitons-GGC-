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
