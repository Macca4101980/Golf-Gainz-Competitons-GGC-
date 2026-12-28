import test from 'node:test';
import assert from 'node:assert/strict';
import {competitionMoneyForGroup,standaloneLedger,recordCompetitionPayment} from '../src/competitionMoney.js';
import {reconcileCompetitionEdit} from '../src/competitionEdit.js';
const now=Date.parse('2026-12-28T20:00:00Z');
function fixture(format='scramble'){
 const players=Array.from({length:24},(_,i)=>({id:`p${i}`,name:`Golfer ${i}`,hi:0}));
 const holes=Array.from({length:18},(_,i)=>({par:4,si:i+1}));
 const c={id:'texmas',societyId:'ngc',format,status:'completed',ends:'2026-12-28T18:00:00Z',entries:players.map(p=>p.id),fee:8,holesMode:'18',scrambleRanking:'decimal',overallSplit:{first:70,second:30,third:0},course:'course',tee:'Green',roundGroups:Array.from({length:6},(_,i)=>({id:`t${i}`,playerIds:players.slice(i*4,i*4+4).map(p=>p.id),teamGross:Array(18).fill(4+i),teamPlayingHandicap:5.6}))};
 const state={players,courses:[{id:'course',tees:[{name:'Green',slope:113,rating:72,holes}]}],comps:[c],cards:[],societies:[{id:'ngc',ownerId:'admin',admins:['otherAdmin']}],audit:[]};
 return {c,state};
}
test('24-person Texas scramble £8 entry 70/30, decimal team score, payouts split four ways',()=>{
 const {c,state}=fixture();const before=structuredClone(state);const l=standaloneLedger(c,state,now);
 assert.equal(l.fund,19200);assert.equal(l.rows.length,24);assert.equal(l.due,19200);assert.equal(l.won,19200);assert.equal(l.unallocated,0);
 assert.deepEqual(l.rows.map(r=>r.won),[...Array(4).fill(3360),...Array(4).fill(1440),...Array(16).fill(0)]);assert.deepEqual(state,before);
});
test('scramble ranks decimal/net countback and excludes incomplete teams',()=>{
 const {c,state}=fixture();c.roundGroups[0].teamGross[17]='';c.roundGroups[1].teamGross=Array(18).fill(4);c.roundGroups[2].teamGross=[...Array(9).fill(5),...Array(9).fill(3)];
 const l=standaloneLedger(c,state,now);assert.equal(l.rows[0].won,0);assert.equal(l.rows[8].won,3360);assert.equal(l.rows[4].won,1440);
});
test('entry fees show for scheduled events; no winnings before completion/full release',()=>{
 const {c,state}=fixture();c.status='scheduled';assert.equal(standaloneLedger(c,state,now-86400000).due,19200);assert.equal(standaloneLedger(c,state,now-86400000).won,0);
 c.status='completed';c.resultsEmbargo={enabled:true,releaseAt:'2026-12-29T18:00:00Z',visibleThroughHole:15};assert.equal(standaloneLedger(c,state,now).won,0);assert.equal(standaloneLedger(c,state,now+86400000).won,19200);
});
test('separate group, league, team event, free, cancelled, draft excluded but daily Eclectic retained',()=>{
 const {c,state}=fixture();state.comps.push({...c,id:'other',societyId:'other'},{...c,id:'wl',leagueId:'wl'},{...c,id:'series',matchplaySeriesId:'series'},{...c,id:'team',teamEventId:'team'},{...c,id:'draft',status:'draft'},{...c,id:'cancel',status:'cancelled'},{...c,id:'free',fee:0},{...c,id:'ec',format:'eclectic',dailyEntryPence:300});
 assert.deepEqual(competitionMoneyForGroup(state,'ngc').map(c=>c.id),['texmas','ec']);
});
test('payments are recorded against one competition/player, admin only and duplicate-safe',()=>{
 const {c,state}=fixture();const other={...c,id:'other'};state.comps.push(other);
 const pay={compId:c.id,playerId:'p0',adminId:'admin',field:'paid',amount:800,at:new Date(now).toISOString(),id:'audit-1'};
 assert.equal(recordCompetitionPayment(state,{...pay,adminId:'p0'},now),state);
 const next=recordCompetitionPayment(state,pay,now);assert.notEqual(next,state);assert.equal(next.comps[1],other);assert.equal(next.cards,state.cards);assert.equal(next.audit.length,1);
 assert.equal(recordCompetitionPayment(next,pay,now),next);
 const paid=recordCompetitionPayment(next,{...pay,id:'audit-2',field:'paidOut',amount:3360},now);
 const row=standaloneLedger(paid.comps[0],paid,now).rows[0];assert.equal(row.due,0);assert.equal(row.paidOut,3360);assert.equal(row.balance,0);
 const edit=reconcileCompetitionEdit(c,{...c,name:'Renamed'},paid.comps[0]);assert.deepEqual(edit.conflicts,[]);assert.deepEqual(edit.merged.competitionReceipts,paid.comps[0].competitionReceipts);
});
test('individual and pair formats use existing scoring and separate 2s pot',()=>{
 const {c,state}=fixture('stableford');c.entries=c.entries.slice(0,4);c.twoClub=true;c.twoFee=1;c.overallSplit={first:100};state.cards=c.entries.map((id,i)=>({id,compId:c.id,playerId:id,playingHandicap:0,gross:Array(18).fill(4+i)}));state.cards[0].gross[0]=2;state.cards[1].gross[0]=2;
 let l=standaloneLedger(c,state,now);assert.equal(l.rows[0].won,3400);assert.equal(l.rows[1].won,200);assert.equal(l.rows[0].fees,900);
 c.format='4bbb-stableford';c.pairs=[{ids:['p0','p1']},{ids:['p2','p3']}];l=standaloneLedger(c,state,now);assert.equal(l.rows[0].won,1800);assert.equal(l.rows[1].won,1800);
});
test('penny allocation conserves total and does not fabricate missing prize winners',()=>{
 const {c,state}=fixture();c.entries=c.entries.slice(0,4);c.fee=0.01;c.roundGroups=c.roundGroups.slice(0,1);c.overallSplit={first:70,second:30};const l=standaloneLedger(c,state,now);assert.equal(l.fund,4);assert.equal(l.won,3);assert.equal(l.unallocated,1);
});
test('9-hole scorecard, scheduled legacy record and 2s only competition',()=>{
 const {c,state}=fixture('stableford');c.status=undefined;c.holesMode='front9';c.entries=c.entries.slice(0,2);c.fee=0;c.twoClub=true;c.twoFee=2;state.cards=c.entries.map((id,i)=>({id,compId:c.id,playerId:id,gross:[...Array(9).fill(4),...Array(9).fill('')],playingHandicap:0}));state.cards[0].gross[0]=2;state.cards[1].gross[15]=2;
 const l=standaloneLedger(c,state,now);assert.equal(l.closed,true);assert.equal(l.rows[0].won,400);assert.equal(l.rows[1].won,0);
});
test('decided early singles match uses the match winner, not stroke total',()=>{
 const {c,state}=fixture('matchplay');c.entries=c.entries.slice(0,2);c.overallSplit={first:100};state.cards=c.entries.map((id,i)=>({id,compId:c.id,playerId:id,gross:[...Array(10).fill(4+i),...Array(8).fill('')],playingHandicap:0}));assert.equal(standaloneLedger(c,state,now).rows[0].won,1600);
});
test('£20 gross fee less £12 breakfast leaves £8 in prizes and £20 entry payment',async()=>{
 const {c,state}=fixture();c.fee=20;c.runningCostPence=1200;const ledger=standaloneLedger(c,state,now);assert.equal(ledger.fund,19200);assert.equal(ledger.runningCosts,28800);assert.equal(ledger.due,48000);assert.equal(ledger.rows[0].won,3360);assert.equal(ledger.rows[0].fees,2000);
 const next=recordCompetitionPayment(state,{compId:c.id,playerId:'p0',adminId:'admin',field:'paid',amount:2000,at:new Date(now).toISOString(),id:'gross-payment'},now);
 const {automaticUpdateEvents}=await import('../src/automaticUpdates.js');const events=automaticUpdateEvents(next,new Set(['ngc']),now).filter(e=>e.eventKey.startsWith('comp-entry-paid:'));assert.equal(events.length,1);assert.equal(events[0].targetPlayerId,'p0');assert.equal(events[0].audience,'member');assert.match(events[0].body,/£20.00 recorded as received/);
 const {leaderboardPayoutLines}=await import('../src/leaderboardPayouts.js');assert.match(leaderboardPayoutLines(c,state,now)[0],/£33.60 each/);
});
test('running costs cannot exceed total entry and zero deduction preserves existing amounts',async()=>{
 const {validateRunningCosts,competitionPrizeEntryPence}=await import('../src/competitionFees.js');assert.deepEqual(validateRunningCosts(20,12),{total:2000,deduction:1200,prize:800});assert.throws(()=>validateRunningCosts(8,12));assert.throws(()=>validateRunningCosts(20,-1));assert.equal(competitionPrizeEntryPence({fee:8}),800);assert.equal(competitionPrizeEntryPence({fee:20,runningCostPence:2000}),0);
});
test('league running costs reduce forecast prize fund without reducing gross collection',async()=>{
 const {leaguePrizeForecast}=await import('../src/leagueMoneyModel.js');const l=leaguePrizeForecast({memberCount:24,entryFeePerPlayer:20,runningCostPerPlayer:12});assert.equal(l.totalCollected,480);assert.equal(l.runningCosts,288);assert.equal(l.entryFund,192);assert.equal(l.seasonEndingFund,192);
});
test('roll-up cost is a configured non-prize contribution with legacy default zero',async()=>{
 const {validateSwindleRules,ROLLUP_DEFAULTS}=await import('../src/swindleRules.js');const {swindleFinancialRules}=await import('../src/swindleFinancialRules.js');const l={swindleRules:{...ROLLUP_DEFAULTS,entryPence:2000,firstEntryPence:2000,runningCostPence:1200}};assert.equal(validateSwindleRules(l.swindleRules).runningCostPence,1200);assert.equal(swindleFinancialRules(l).runningCostPence,1200);assert.throws(()=>validateSwindleRules({...l.swindleRules,runningCostPence:2100}));assert.equal(swindleFinancialRules({}).runningCostPence,0);
});

test('partial refund adjusts correct entry and fund without touching scores; duplicate and stale requests rejected',()=>{
 const {c,state}=fixture(); c.fee=20;c.runningCostPence=1200;c.competitionReceipts={p0:{paid:2000}};
 const refund={compId:c.id,playerId:'p0',adminId:'admin',field:'refund',amount:500,allocation:'prize',reason:'Partial refund',expectedRefunded:0,id:'refund-1',at:new Date(now).toISOString()};
 assert.equal(recordCompetitionPayment(state,{...refund,adminId:'p0'},now),state);
 assert.equal(recordCompetitionPayment(state,{...refund,amount:2001},now),state);
 const next=recordCompetitionPayment(state,refund,now),l=standaloneLedger(next.comps[0],next,now),r=l.rows[0];
 assert.equal(r.fees,1500);assert.equal(r.paid,2000);assert.equal(r.refunded,500);assert.equal(r.netPaid,1500);assert.equal(r.due,0);assert.equal(r.paidOut,0);assert.equal(l.fund,18700);assert.equal(l.runningCosts,28800);assert.equal(next.comps[0].roundGroups,c.roundGroups);assert.equal(next.cards,state.cards);
 assert.equal(recordCompetitionPayment(next,refund,now),next);assert.equal(recordCompetitionPayment(next,{...refund,id:'refund-2'},now),next);
 assert.equal(next.audit.at(-1).action,'COMPETITION ENTRY REFUND');
});
test('running-cost and cash-only refunds are distinct; a withdrawn golfer does not reduce the prize pot twice',()=>{
 const {c,state}=fixture();c.fee=20;c.runningCostPence=1200;c.competitionReceipts={p0:{paid:2000}};
 const q={compId:c.id,playerId:'p0',adminId:'admin',field:'refund',amount:500,expectedRefunded:0,id:'refund-1',at:new Date(now).toISOString()};
 let next=recordCompetitionPayment(state,{...q,allocation:'cost'},now),l=standaloneLedger(next.comps[0],next,now);
 assert.equal(l.fund,19200);assert.equal(l.runningCosts,28300);assert.equal(l.rows[0].due,0);
 next=recordCompetitionPayment(state,{...q,allocation:'cash'},now);l=standaloneLedger(next.comps[0],next,now);assert.equal(l.fund,19200);assert.equal(l.runningCosts,28800);assert.equal(l.rows[0].due,500);
 c.entries=c.entries.filter(id=>id!=='p0');next=recordCompetitionPayment(state,{...q,amount:2000},now);l=standaloneLedger(next.comps[0],next,now);
 assert.equal(l.fund,18400);assert.equal(l.runningCosts,27600);const withdrawn=l.rows.find(r=>r.playerId==='p0');assert.equal(withdrawn.refunded,2000);assert.equal(withdrawn.balance,0);
});
test('refund notifications are separate and target only the refunded golfer',async()=>{
 const {c,state}=fixture();c.competitionReceipts={p0:{paid:800}};
 const next=recordCompetitionPayment(state,{compId:c.id,playerId:'p0',adminId:'admin',field:'refund',amount:300,expectedRefunded:0,id:'refund-notify',at:new Date(now).toISOString()},now);
 const {automaticUpdateEvents}=await import('../src/automaticUpdates.js');const events=automaticUpdateEvents(next,new Set(['ngc']),now).filter(e=>e.eventKey.startsWith('comp-refund:'));
 assert.equal(events.length,1);assert.equal(events[0].targetPlayerId,'p0');assert.equal(events[0].audience,'member');assert.match(events[0].body,/£3.00/);
});
test('cash ledger reconciles an overpaid entry, paid prize and cash-only refund',()=>{
 const {c,state}=fixture();c.entries=c.entries.slice(0,19);c.roundGroups=c.roundGroups.slice(0,5);c.roundGroups[4].playerIds=c.roundGroups[4].playerIds.slice(0,3);
 c.fee=15;c.runningCostPence=500;c.competitionReceipts={p4:{paid:2000,paidOut:1425}};
 const before=standaloneLedger(c,state,now);const row=before.rows.find(r=>r.playerId==='p4');
 assert.deepEqual([row.paid,row.refunded,row.paidOut,row.won,row.fees,row.balance],[2000,0,1425,1425,1500,500]);
 const next=recordCompetitionPayment(state,{compId:c.id,playerId:'p4',adminId:'admin',field:'refund',amount:500,allocation:'cash',reason:'Entry overpayment',expectedRefunded:0,at:new Date(now).toISOString(),id:'cash-refund'},now);
 const after=standaloneLedger(next.comps[0],next,now),settled=after.rows.find(r=>r.playerId==='p4');
 assert.deepEqual([settled.paid,settled.refunded,settled.paidOut,settled.won,settled.fees,settled.balance],[2000,500,1425,1425,1500,0]);
 assert.equal(after.fund,before.fund);assert.equal(after.netPaidIn-after.paidOut,before.netPaidIn-before.paidOut-500);
 assert.equal(next.cards,state.cards);
});
