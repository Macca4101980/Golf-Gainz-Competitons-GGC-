import {historicalSwindlePrizeDisplay} from '../src/historicalSwindle.js';
import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {historicalSwindleTables,historicalSwindleMoney,historicalSwindleRows} from '../src/historicalSwindle.js';
import {buildPublicLeagueLeaderboard,buildPublicLeaderboard} from '../src/publicLeaderboard.js';
import {progressBuilderCompetitions} from '../src/competitionProgression.js';
const league={id:'archive',name:'Archive',memberIds:['a','b'],builderTemplateId:'swindle-rollup',seasonRules:{scoring:'stableford-total'},historicalSwindle:{schemaVersion:1,bestCount:8,funds:{remainingPence:100},golfers:{a:{blobEntries:[0,2]},b:{blobEntries:[1]}}}};
const c={id:'w1',leagueId:'archive',name:'Week 1',format:'stableford',status:'completed',starts:'2025-01-01',historicalSwindle:{rows:[{playerId:'a',front:20,back:18,recordedOverall:0,cashWonPence:1000},{playerId:'b',front:15,back:null,recordedOverall:15,cashWonPence:500}]}};
const state={players:[{id:'a',name:'A'},{id:'b',name:'B'}],leagues:[league],comps:[c],cards:[],societies:[],courses:[]};
test('archive uses supplied totals, flags a missing nine and never manufactures cards',()=>{
 const before=structuredClone(state),tables=historicalSwindleTables(league,state);
 assert.equal(tables.tables.overall[0].total,38);assert.equal(tables.tables.back.find(r=>r.playerId==='b').played,0);
 assert.equal(historicalSwindleRows(c)[1].overall,15);assert.equal(c.historicalSwindle.rows[0].recordedOverall,0);
 assert.deepEqual(state,before);assert.deepEqual(progressBuilderCompetitions(state).cards,[]);
});
test('archive money uses recorded winnings and preserves unknown payment status',()=>{
 const money=historicalSwindleMoney(league,state);assert.equal(money.rows[0].winningsPence,1000);assert.equal(money.rows[0].blobCount,2);assert.equal(money.funds.remainingPence,100);
 assert.equal(money.rows[0].paidPence,undefined);assert.equal(money.rows[0].owedPence,undefined);
});
test('shared results include all three score totals and exclude financial records',()=>{
 const overall=buildPublicLeagueLeaderboard(league,state),weekly=buildPublicLeaderboard(c,state);
 assert.match(overall.rows[0].result,/38 pts · F 20 \/ B 18/);
 assert.match(weekly.rows[1].result,/F 15 \/ B —/);
 for(const payload of [overall,weekly]){const json=JSON.stringify(payload);assert.doesNotMatch(json,/£|cashWon|winnings|funds|remainingPence|blobFines|Won/);}
 assert.ok(!JSON.stringify(overall).includes('golfers'));assert.ok(!JSON.stringify(weekly).includes('recordedOverall'));
});
const privateImport=process.env.SWINDLE_ARCHIVE_FIXTURE?JSON.parse(readFileSync(process.env.SWINDLE_ARCHIVE_FIXTURE)):null;
test('private archive imports every golfer/event and matches cached best-eight and winnings records',{skip:!privateImport},()=>{
 const l=privateImport.league,s={players:privateImport.records.filter(r=>r.kind==='players').map(r=>r.data),comps:privateImport.records.filter(r=>r.kind==='comps').map(r=>r.data),cards:[]};
 const result=historicalSwindleTables(l,s),money=historicalSwindleMoney(l,s);
 assert.equal(s.players.length,l.memberIds.length);assert.equal(result.competitions.length,l.targetCompetitions);
 for(const row of money.rows)assert.equal(row.winningsPence,l.historicalSwindle.golfers[row.playerId].sourceCashWonPence);
 assert.equal(money.rows.reduce((n,r)=>n+r.blobCount,0),money.funds.blobs);
 assert.equal(money.funds.celebrationPence-money.funds.charityExpensePence-money.funds.prizeExpensePence,money.funds.remainingPence);
 assert.ok(s.comps.every(c=>c.status==='completed'&&c.entries.length>0));
});

test('weekly prize highlights pass down after overall and front winners, one prize per golfer',()=>{
 const comp={historicalSwindle:{rows:[{playerId:'a',front:25,back:25},{playerId:'b',front:24,back:24},{playerId:'c',front:23,back:23}]}};
 const before=structuredClone(comp),r=historicalSwindlePrizeDisplay(comp);
 assert.deepEqual(r.awards,[{playerId:'a',category:'overall'},{playerId:'b',category:'front'},{playerId:'c',category:'back'}]);
 assert.equal(new Set(r.awards.map(a=>a.playerId)).size,3);assert.deepEqual(comp,before);
});
test('ambiguous archive ties are unmarked instead of awarding duplicate prizes',()=>{
 const comp={historicalSwindle:{rows:[{playerId:'a',front:20,back:20},{playerId:'b',front:20,back:20},{playerId:'c',front:18,back:19}]}};
 assert.deepEqual(historicalSwindlePrizeDisplay(comp),{awards:[],pending:['overall']});
 comp.historicalSwindle.rows[0].cashWonPence=5000;comp.historicalSwindle.rows[1].cashWonPence=2500;
 assert.deepEqual(historicalSwindlePrizeDisplay(comp).awards.map(a=>a.playerId),['a','b','c']);
});
