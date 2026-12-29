import test from 'node:test';
import assert from 'node:assert/strict';
import {myMoneyStatement} from '../src/myMoneyStatement.js';
import {standaloneLedger} from '../src/competitionMoney.js';

const now=Date.parse('2026-12-29T12:00:00Z');
const date=n=>`2026-12-${n}T12:00:00Z`;
function fixture(format='scramble'){
 const players=Array.from({length:23},(_,i)=>({id:'p'+i,name:'Golfer '+i,hi:0}));
 const holes=Array.from({length:18},(_,i)=>({par:4,si:i+1}));
 const c={id:'texmas',name:'Te-Xmas Scramble',societyId:'ngc',format,status:'completed',statusChangedAt:date(28),ends:date(28),entries:players.map(p=>p.id),fee:15,runningCostPence:500,holesMode:'18',scrambleRanking:'decimal',overallSplit:{first:70,second:30,third:0},course:'course',tee:'Green',roundGroups:Array.from({length:6},(_,i)=>({id:'t'+i,playerIds:players.slice(i*4,i*4+4).map(p=>p.id),startedAt:date(27),teamGross:Array(18).fill(4+i),teamPlayingHandicap:5.6})),competitionReceipts:{p4:{paid:2000,paidAt:date(25),refunds:[{id:'ref',amount:500,allocation:'cash',at:date(26)}]}}};
 const state={players,courses:[{id:'course',tees:[{name:'Green',slope:113,rating:72,holes}]}],comps:[c],leagues:[],cards:[],societies:[{id:'ngc'}],audit:[]};
 return {state,c};
}
test('Te-Xmas statement preserves receipt, refund, charge and £17.25 winnings in date order',()=>{
 const {state,c}=fixture();const before=structuredClone(state);
 const m=myMoneyStatement(state,'p4',now);
 assert.deepEqual(m.transactions.map(t=>[t.type,t.amount,t.balance]),[['receipt',2000,2000],['refund',-500,1500],['fee',-1500,0],['prize',1725,1725]]);
 assert.deepEqual([m.paidIn,m.refunded,m.paidOut,m.balance],[2000,500,0,1725]);
 assert.equal(m.balance,standaloneLedger(c,state,now).rows.find(r=>r.playerId==='p4').balance);
 assert.deepEqual(state,before);
});
test('upcoming fee is separate: receipt increases balance; started round deducts exactly once',()=>{
 const {state,c}=fixture();c.status='scheduled';c.roundGroups=[];c.ends='2027-01-02T12:00:00Z';
 const m=myMoneyStatement(state,'p4',now);
 assert.equal(m.balance,1500);assert.equal(m.pendingTotal,1500);
 c.roundGroups=[{id:'g',playerIds:['p4'],startedAt:date(29)}];
 const start=myMoneyStatement(state,'p4',now);
 assert.equal(start.balance,0);assert.equal(start.pendingTotal,0);
 assert.equal(start.transactions.filter(t=>t.type==='fee').length,1);
});
test('all standalone competition formats use the same start and fee rules without mutating records',()=>{
 for(const format of ['stableford','stroke','gross-stroke','max-score','par-bogey','modified-stableford','waltz','scramble','scramble-standard','pairs-scramble','florida','shamble','foursomes','greensomes','gruesomes','pinehurst','matchplay','4bbb-match','fourball-match','foursomes-match','4bbb-stableford','blind-pairs','nassau','skins','sixes','quota','flag']){
  const {state,c}=fixture(format);c.status='scheduled';c.ends='2027-01-02T12:00:00Z';
  const before=structuredClone(state);const m=myMoneyStatement(state,'p4',now);
  assert.equal(m.balance,0,format);assert.equal(m.paidIn,2000,format);assert.equal(m.refunded,500,format);assert.equal(m.pendingTotal,0,format);assert.deepEqual(state,before,format);
 }
});
test('no provisional winnings or unrelated player/group payments leak into statement',()=>{
 const {state,c}=fixture();c.resultsEmbargo={enabled:true,releaseMode:'manual',hiddenHoles:[16,17,18]};
 c.competitionReceipts.p5={paid:99999};
 assert.equal(myMoneyStatement(state,'p4',now).balance,0);
 assert.equal(myMoneyStatement(state,'not-entrant',now).transactions.length,0);
});
test('historical receipts use recorded total, not partial audit history; payout is deducted once',()=>{
 const {state,c}=fixture();c.competitionReceipts.p4.paidOut=1000;
 state.audit=[{id:'partial',compId:c.id,playerId:'p4',action:'COMPETITION FEES RECEIVED',amountPence:500,at:date(25)}];
 const m=myMoneyStatement(state,'p4',now);
 assert.equal(m.paidIn,2000);assert.equal(m.paidOut,1000);assert.equal(m.balance,725);assert.equal(m.transactions.find(t=>t.type==='payout').at,null);
});
test('paid Eclectic counts each started day only once and reconciles gross/net prizes, receipts and payouts',()=>{
 for(const eclecticScoring of ['gross','nett']){
  const {state,c}=fixture('eclectic');delete c.competitionReceipts;
  c.dailyEntryPence=300;c.runningCostPence=0;c.eclecticScoring=eclecticScoring;c.eclecticRounds=3;c.roundSchedule=[{id:'d1',name:'Day 1',starts:date(25),ends:date(26)},{id:'d2',name:'Day 2',starts:date(26),ends:date(27)},{id:'d3',name:'Day 3',starts:date(27),ends:date(28)}];
  c.dailyReceipts={p4:{days:['d1'],daysAt:date(26),paidOut:100,paidOutAt:date(29)}};
  state.cards=[{id:'a',playerId:'p4',compId:c.id,playingHandicap:0,gross:Array(18).fill(4),eclecticStarts:['d1','d3'],eclecticRounds:[{scheduleId:'d1',round:1,gross:Array(18).fill(4)}]}];
  const m=myMoneyStatement(state,'p4',now);
  assert.equal(m.transactions.filter(t=>t.type==='fee').length,2);
  assert.equal(m.paidIn,300);assert.equal(m.paidOut,100);assert.equal(m.balance,200);
 }
});
test('Winter League entry is charged once even across many rounds; league comps not duplicated',()=>{
 const {state,c}=fixture();const members=['p4','p5'];const league={id:'l',name:'Winter League',societyId:'ngc',memberIds:members,teams:[{id:'t',memberIds:members}],moneySettings:{entryFee:12,twosFee:8,weeklyPrizePerPlayer:0},moneyPaidIn:{p4:true},moneyPaymentsById:{payout:{id:'payout',playerId:'p4',amountPence:171,at:date(29)}}};
 state.leagues=[league];c.leagueId='l';c.status='live';c.ends='2027-01-01';state.comps.push({...c,id:'week2'});
 const m=myMoneyStatement(state,'p4',now);
 assert.equal(m.paidIn,2000);assert.equal(m.paidOut,171);assert.equal(m.balance,-171);assert.equal(m.transactions.filter(t=>t.type==='fee').length,1);
});
test('two groups aggregate without conflating account identities',()=>{
 const {state,c}=fixture();state.comps.push({...c,id:'second',societyId:'another',status:'scheduled',ends:'2027-01-01',roundGroups:[],competitionReceipts:{}});
 const m=myMoneyStatement(state,'p4',now);assert.equal(m.balance,1725);assert.equal(m.pendingTotal,1500);assert.equal(m.pending[0].groupId,'another');
});
test('historical Swindle does not assume unknown payouts; confirmed opening balances reconcile',()=>{
 const l={id:'l',name:'Archived Swindle',societyId:'g',memberIds:['a','b'],builderTemplateId:'swindle-rollup',historicalSwindle:{schemaVersion:1,bestCount:8,funds:{remainingPence:10000}},swindleTransactionsById:{}};
 const c={id:'c',leagueId:'l',status:'completed',historicalSwindle:{rows:[{playerId:'a',front:20,back:20,cashWonPence:5000}]}};
 const state={leagues:[l],comps:[c],cards:[],players:[{id:'a',name:'A'},{id:'b',name:'B'}],societies:[{id:'g',ownerId:'a',members:['a','b']}]};
 assert.deepEqual(myMoneyStatement(state,'a',now).unconfirmed,['Archived Swindle']);assert.equal(myMoneyStatement(state,'a',now).balance,0);
 l.swindleOpeningPaidById={a:{amountPence:1000}};
 l.swindleTransactionsById={p:{id:'p',type:'payment',playerId:'a',amountPence:1500,at:date(29),description:'Part payout'}};
 const m=myMoneyStatement(state,'a',now);assert.equal(m.balance,2500);assert.equal(m.paidOut,2500);assert.equal(m.unconfirmed.length,0);
});

import {cancelEclecticDay,recordEclecticCancellationRefund,eclecticLedger,startPaidDay} from '../src/eclecticMoney.js';
import {recordCompetitionPayment} from '../src/competitionMoney.js';
import {eclecticBestGross} from '../src/eclectic.js';
import {windowStatus} from '../src/roundSchedule.js';

test('cancelled standalone competitions remove all fees and preserve recorded cash in every format',()=>{
 for(const format of ['stableford','stroke','gross-stroke','max-score','par-bogey','modified-stableford','waltz','scramble','scramble-standard','pairs-scramble','florida','shamble','foursomes','greensomes','gruesomes','pinehurst','matchplay','4bbb-match','fourball-match','foursomes-match','4bbb-stableford','blind-pairs','nassau','skins','sixes','quota','flag']){
  const {state,c}=fixture(format);c.status='cancelled';
  state.societies[0].ownerId='admin';
  const before=structuredClone(state);
  const row=standaloneLedger(c,state,now).rows.find(r=>r.playerId==='p4');
  assert.equal(row.due,0,format);assert.equal(row.refundOwed,1500,format);
  const statement=myMoneyStatement(state,'p4',now);
  assert.equal(statement.balance,1500);assert.equal(statement.refundOwedTotal,1500);assert.equal(statement.refunded,500);
  assert.equal(myMoneyStatement(state,'p5',now).balance,0);
  assert.deepEqual(state,before);
  const payment={compId:c.id,playerId:'p4',adminId:'admin',field:'refund',allocation:'cash',amount:1500,id:'cancel-ref',expectedRefunded:500,at:date(29)};
  const next=recordCompetitionPayment(state,payment,now);
  assert.equal(myMoneyStatement(next,'p4',now).refundOwedTotal,0);
  assert.equal(myMoneyStatement(next,'p4',now).refunded,2000);
  assert.equal(recordCompetitionPayment(next,payment,now),next);
  assert.deepEqual(next.cards,state.cards);
 }
});
test('cancelling one Winter League week never refunds a season entry paid once',()=>{
 const {state,c}=fixture('stableford');
 const league={id:'l',name:'Winter League',societyId:'ngc',memberIds:['p4','p5'],teams:[{id:'t',memberIds:['p4','p5']}],moneySettings:{entryFee:12,twosFee:8,weeklyPrizePerPlayer:0},moneyPaidIn:{p4:true}};
 state.leagues=[league];c.leagueId='l';c.status='cancelled';
 const m=myMoneyStatement(state,'p4',now);
 assert.equal(m.paidIn,2000);assert.equal(m.refundOwedTotal,0);assert.equal(m.balance,0);
});
test('Eclectic cancellation refunds paid day only, removes unpaid fees, preserves scores and receipt history',()=>{
 const {state,c}=fixture('eclectic');delete c.competitionReceipts;c.status='live';c.dailyEntryPence=300;c.runningCostPence=0;c.eclecticScoring='gross';
 c.roundSchedule=[{id:'d1',name:'Day 1',starts:date(25),ends:date(26)},{id:'d2',name:'Day 2',starts:date(26),ends:date(27)},{id:'d3',name:'Day 3',starts:date(27),ends:date(28)}];c.ends=date(28);
 c.dailyReceipts={p4:{days:['d1','d3'],daysAt:date(28)}};
 state.societies[0].ownerId='admin';
 state.cards=[{id:'a',playerId:'p4',compId:c.id,playingHandicap:0,gross:Array(18).fill(''),eclecticStarts:['d1','d2','d3'],eclecticRounds:[{scheduleId:'d1',round:1,gross:Array(18).fill(2)},{scheduleId:'d3',round:3,gross:Array(18).fill(4)}]}];
 const cancel=dayId=>({compId:c.id,dayId,adminId:'admin',at:date(29),id:'cancel-'+dayId});
 assert.throws(()=>cancelEclecticDay(state,{...cancel('d1'),adminId:'p4'}));
 let next=cancelEclecticDay(state,cancel('d1'));next=cancelEclecticDay(next,cancel('d2'));
 const comp=next.comps[0],row=eclecticLedger(comp,next,now-86400000*5).rows[0];
 assert.equal(row.paid,600);assert.equal(row.fees,300);assert.equal(row.due,0);assert.equal(row.refundOwed,300);
 assert.deepEqual(next.cards,state.cards);assert.deepEqual(comp.dailyReceipts,c.dailyReceipts);
 assert.equal(windowStatus(comp.roundSchedule[0]),'cancelled');
 assert.throws(()=>startPaidDay(state.cards[0],comp,Date.parse(date(25))));
 assert.deepEqual(eclecticBestGross(state.cards[0],18,true,comp),Array(18).fill(4));
 const refund={compId:c.id,dayId:'d1',playerId:'p4',adminId:'admin',at:date(29),id:'refund',amount:300};
 const paid=recordEclecticCancellationRefund(next,refund);assert.equal(recordEclecticCancellationRefund(paid,refund),paid);
 assert.equal(myMoneyStatement(paid,'p4',now).refundOwedTotal,0);
 assert.equal(myMoneyStatement(paid,'p4',now).refunded,300);
 assert.deepEqual(paid.comps[0].dailyReceipts.p4.days,['d1','d3']);
 assert.deepEqual(paid.cards,state.cards);
});
