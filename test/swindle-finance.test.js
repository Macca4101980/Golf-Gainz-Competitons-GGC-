import test from 'node:test';
import assert from 'node:assert/strict';
import {swindleFinance,makeSwindleFinanceTransaction,swindleFinancePlayerSummary} from '../src/swindleFinance.js';
import {saveSwindleMoneyDefaults,saveSwindleEventMoneyRules,swindleFinancialRules} from '../src/swindleFinancialRules.js';
import {swindleDraw,swindleMoneyLedger} from '../src/swindle.js';
const fixture=()=>{const l={id:'l',societyId:'g',memberIds:['a','b'],builderTemplateId:'swindle-rollup',historicalSwindle:{schemaVersion:1,bestCount:8,funds:{remainingPence:10000}},swindleTransactionsById:{}},c={id:'c',leagueId:'l',status:'completed',historicalSwindle:{rows:[{playerId:'a',front:20,back:20,cashWonPence:5000}]}};return {l,state:{leagues:[l],comps:[c],cards:[],players:[{id:'a',name:'A'},{id:'b',name:'B'}],societies:[{id:'g',ownerId:'a',members:['a','b']}]}};};
test('archive uses modern ledger without assuming old winnings were paid or unpaid',()=>{const {l,state}=fixture(),r=swindleFinance(l,state).balances[0];assert.equal(r.earnedPence,5000);assert.equal(r.paidPence,null);assert.equal(r.owedPence,null);assert.throws(()=>makeSwindleFinanceTransaction({league:l,state,actor:'a',type:'payment',playerId:'a',amountPence:100,description:'Pay'}),/Confirm/);});
test('opening confirmations and partial/full payouts persist after save/reopen without double-counting prior cash',()=>{const {l,state}=fixture();l.swindleOpeningPaidById={a:{amountPence:1000}};const t=makeSwindleFinanceTransaction({league:l,state,actor:'a',type:'payment',playerId:'a',amountPence:1500,description:'Part payout'});l.swindleTransactionsById[t.id]=t;let r=swindleFinance(l,state).balances[0];assert.equal(r.paidPence,2500);assert.equal(r.owedPence,2500);assert.equal(swindleFinance(l,state).paidPence,1500);const reopened=JSON.parse(JSON.stringify(state));r=swindleFinance(reopened.leagues[0],reopened).balances[0];assert.equal(r.owedPence,2500);assert.throws(()=>makeSwindleFinanceTransaction({league:l,state,actor:'a',type:'payment',playerId:'a',amountPence:2501,description:'Too much'}),/exceeds/);assert.equal(swindleFinancePlayerSummary(l,state,'a').paidPence,2500);});
test('only administrators record payments; custom funds and correction history survive',()=>{const {l,state}=fixture();l.swindleCustomFunds={trip:'Golf trip'};assert.throws(()=>makeSwindleFinanceTransaction({league:l,state,actor:'b',type:'expense',amountPence:100,description:'Spend',fund:'trip'}),/administrators/);const t=makeSwindleFinanceTransaction({league:l,state,actor:'a',type:'expense',amountPence:100,description:'Spend',fund:'trip'});l.swindleTransactionsById[t.id]={...t,voided:true,voidReason:'Wrong fund'};assert.equal(swindleFinance(l,state).expensesPence,0);assert.equal(swindleFinance(l,state).allTransactions.length,1);});
test('manual prize changes preserve recorded payments and identify overpayment after corrections',()=>{const {l,state}=fixture();l.swindleOpeningPaidById={a:{amountPence:5000}};const t=makeSwindleFinanceTransaction({league:l,state,actor:'a',type:'prize-adjustment',playerId:'a',amountPence:-1000,description:'Correct prize'});l.swindleTransactionsById[t.id]=t;const r=swindleFinance(l,state).balances[0];assert.equal(r.earnedPence,4000);assert.equal(r.paidPence,5000);assert.equal(r.overpaidPence,1000);});
test('future fee configuration freezes played events and validates prize shares',()=>{const {l,state}=fixture();delete l.historicalSwindle;delete state.comps[0].historicalSwindle;const original=swindleFinancialRules(l);state.comps.push({id:'future',leagueId:'l',status:'draft'});const next=saveSwindleMoneyDefaults(state,'l',{...original,entryPence:800,firstEntryPence:1600});assert.equal(next.comps[0].swindleMoneyRules.entryPence,700);assert.equal(swindleFinancialRules(next.leagues[0],next.comps[1]).entryPence,800);assert.equal(state.leagues[0].swindleMoneyDefaults,undefined);assert.throws(()=>saveSwindleMoneyDefaults(state,'l',{...original,frontPercent:50}),/shares/);});

test('a newly configured Swindle draw drives backend-ready fees, prizes and payouts using its saved financial snapshot',()=>{
 const ids=['a','b','c','d','e','f'];
 const league={id:'l',societyId:'g',builderTemplateId:'swindle-rollup',memberIds:ids,swindleRules:{tiePolicy:'share'},swindleMoneyDefaults:{entryPence:800,firstEntryPence:1600}};
 const holes=Array.from({length:18},(_,i)=>({n:i+1,si:i+1,par:4}));
 const c={id:'c',leagueId:'l',societyId:'g',name:'New Swindle',format:'stableford',status:'draft',courseSnapshot:{tee:{name:'QA',slope:113,rating:72,holes}}};
 const state={leagues:[league],comps:[c],players:ids.map(id=>({id,name:id,hi:0})),cards:[],societies:[{id:'g',ownerId:'a',members:ids}]};
 const drawn=swindleDraw(league,c,state,ids,[],()=>.5);drawn.status='completed';state.comps=[drawn];
 state.cards=ids.map((id,i)=>({id:'card'+id,compId:'c',playerId:id,playingHandicap:0,gross:Array(18).fill(4+i),submitted:true}));
 let ledger=swindleMoneyLedger(league,state);assert.equal(ledger.events[0].active,true);assert.equal(ledger.charges.reduce((n,c)=>n+c.amountPence,0),13200);
 assert.equal(ledger.prizes.reduce((n,p)=>n+p.amountPence,0)+Object.values(ledger.funds).reduce((n,v)=>n+v,0),13200);
 const persisted=JSON.parse(JSON.stringify(state));persisted.leagues[0].swindleMoneyDefaults={entryPence:900,firstEntryPence:1700};
 assert.equal(swindleMoneyLedger(persisted.leagues[0],persisted).charges[0].amountPence,1600);
 const finance=swindleFinance(league,state),winner=finance.balances.find(r=>r.owedPence>0);
 const payment=makeSwindleFinanceTransaction({league,state,actor:'a',type:'payment',playerId:winner.playerId,amountPence:winner.owedPence,description:'Full payout'});
 league.swindleTransactionsById={[payment.id]:payment};assert.equal(swindleFinance(league,state).balances.find(r=>r.playerId===winner.playerId).owedPence,0);
});

test('an unplayed event can override money defaults, but entered scores and completed events lock its rules',()=>{
 const {l,state}=fixture();delete l.historicalSwindle;state.comps=[{id:'new',name:'New event',leagueId:'l',status:'draft'}];
 const rules={...swindleFinancialRules(l),entryPence:900,firstEntryPence:1700};
 const next=saveSwindleEventMoneyRules(state,'new',rules);assert.equal(next.comps[0].swindleMoneyRules.entryPence,900);
 state.cards=[{id:'card',compId:'new',gross:[0]}];assert.throws(()=>saveSwindleEventMoneyRules(state,'new',rules),/cannot be rewritten/);
});

test('the modern finance settings can be saved on an archive without rewriting imported prizes or funds',()=>{const {l,state}=fixture(),before=structuredClone(state.comps),funds=structuredClone(l.historicalSwindle.funds);const next=saveSwindleMoneyDefaults(state,'l',{...swindleFinancialRules(l),entryPence:800,firstEntryPence:1600});assert.deepEqual(next.comps,before);assert.deepEqual(next.leagues[0].historicalSwindle.funds,funds);assert.equal(swindleFinance(next.leagues[0],next).balances[0].earnedPence,5000);});
