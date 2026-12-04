import {swindleDrawEmail} from '../src/swindle.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {SWINDLE_DEFAULTS as r,validateSwindleRules,assertSwindleField} from '../src/swindleRules.js';
import {swindleDailyAwards,swindleAdjustments,swindleHistory,swindleCardHandicap,swindleStandings,swindleStandingsFromResults,swindleDraw,swindleStartError,swindleMoneyLedger,swindleTransaction} from '../src/swindle.js';
import {verifySwindleWorkbook} from '../src/swindleVerification.js';
import {scoreCard} from '../src/scoring.js';
import {recommendTemplates,builderScoringFormats} from '../src/competitionBuilder.js';
import {seasonRules,leagueCompetitionPreset,seasonStandings} from '../src/seasonCompetition.js';
import {playerMoneySummaries} from '../src/leagueMoneyLedger.js';
import {leaderboardPayoutLines} from '../src/leaderboardPayouts.js';
import {competitionPlayingRosterError} from '../src/competitionRoster.js';
import {toRecordSnapshot,applyRecordSnapshot} from '../src/recordModel.js';
const ids=Array.from({length:6},(_,i)=>`p${i}`);
const holes=Array.from({length:18},(_,i)=>({n:i+1,si:i+1,par:4}));
function fixture(){
 const league={id:'sw',societyId:'group',builderTemplateId:'swindle-rollup',format:'stableford',seasonRules:seasonRules('swindle-rollup'),swindleRules:{...r,tiePolicy:'share'},memberIds:ids,startingHandicaps:Object.fromEntries(ids.map(id=>[id,0]))};
 const c={id:'c1',leagueId:'sw',societyId:'group',name:'Week 1',starts:'2026-01-01',status:'completed',format:'stableford',holesMode:'18',courseSnapshot:{tee:{name:'Green',rating:72,slope:113,holes}},swindlePlayerIds:ids,entries:ids};
 const cards=ids.map((playerId,i)=>({id:`card${i}`,compId:c.id,playerId,playingHandicap:0,submitted:true,gross:Array(18).fill(4+i)}));
 return {league,c,state:{societies:[{id:'group',ownerId:'p0',members:ids}],players:ids.map(id=>({id,name:id,hi:0})),leagues:[league],comps:[c],cards}};
}
const row=(playerId,front,back,holePoints)=>({playerId,front,back,overall:front+back,holePoints});

test('Swindle has its own builder category, individual Stableford and 100% handoff',()=>{
 assert.deepEqual(recommendTemplates({audience:'individual',style:'course',structure:'swindle'}).map(t=>t.id),['swindle-rollup']);
 assert.deepEqual(builderScoringFormats('individual','swindle-rollup').map(f=>f.id),['stableford']);
 assert.equal(leagueCompetitionPreset({id:'sw',builderTemplateId:'swindle-rollup',format:'stableford'}).handicapAllowance,100);
});
test('prizes pass down overall/front/back with exactly one cut; low recovery does not stack',()=>{
 const rows=[row('a',24,24),row('b',23,22),row('c',22,23),row('d',10,10)];
 const result=swindleDailyAwards(rows,r,3600);
 assert.deepEqual(result.awards.map(a=>[a.playerId,a.category,a.amountPence]),[['a','overall',1800],['b','front',900],['c','back',900]]);
 assert.equal(result.unawardedPence,0);
 assert.deepEqual(swindleAdjustments(rows,result.awards,['d'],r).map(a=>a.adjustment),[-3,-1,-1,2]);
 assert.equal(swindleAdjustments([row('a',20,20),row('b',19,19)], [{playerId:'a',category:'overall'}],[],r)[0].adjustment,-2);
 assert.equal(swindleAdjustments(rows,[],['d'],{...r,recoveryOverlap:'add'})[3].adjustment,3);
});
test('countback uses late-hole scores, and identical countback awaits organiser adjudication',()=>{
 const a=Array(18).fill(2),b=[...a];a[0]=1;a[17]=3;
 const rows=[row('a',17,19,a),row('b',18,18,b),row('c',9,9,Array(18).fill(1)),row('d',8,8,Array(18).fill(1))];
 assert.equal(swindleDailyAwards(rows,r,3600).awards[0].playerId,'a');
 rows[0]=row('a',18,18,b);
 assert.equal(swindleDailyAwards(rows,r,3600).pending[0].category,'overall');
 assert.deepEqual(swindleDailyAwards(rows,r,3600).awards,[]);
 assert.equal(swindleDailyAwards(rows,r,3600,{overall:'a'}).awards[0].playerId,'a');
 assert.ok(swindleDailyAwards(rows,r,3600,{overall:'outside'}).pending.length);
});
test('shared cash ties conserve every penny with one prize each',()=>{
 const rows=[row('a',20,20),row('b',20,20),row('c',19,18),row('d',18,19),row('e',1,1)];
 const result=swindleDailyAwards(rows,{...r,tiePolicy:'share'},3601);
 assert.equal(result.awards.reduce((n,a)=>n+a.amountPence,0),3601);
 assert.equal(new Set(result.awards.map(a=>a.playerId)).size,result.awards.length);
});
test('best-X tables count each nine separately and retain played zero and attendance',()=>{
 const results=[{playerId:'a',competitionId:'1',front:20,back:10,overall:30},{playerId:'a',competitionId:'2',front:10,back:20,overall:30},{playerId:'a',competitionId:'3',front:0,back:31,overall:31}];
 const tables=swindleStandingsFromResults(results,['a'],{bestCount:1,minAppearances:3});
 assert.equal(tables.front[0].total,20);assert.equal(tables.back[0].total,31);assert.equal(tables.overall[0].total,31);
 assert.equal(tables.front[0].played,3);assert.equal(tables.front[0].eligible,true);
 assert.deepEqual(tables.front[0].countingCompetitionIds,['1']);
});
test('field limits and draw enforce minimum attendance, guest capacity, unique golfers and locked groups',()=>{
 const {league,c,state}=fixture();
 assert.throws(()=>assertSwindleField(league,ids.slice(0,5)),/at least 6/);
 assert.throws(()=>assertSwindleField(league,[...ids,ids[0]]),/once/);
 assert.throws(()=>assertSwindleField(league,ids,ids.slice(0,3)),/2 guests/);
 assert.throws(()=>assertSwindleField(league,ids,['outside']),/attending/);
 assert.throws(()=>swindleDraw(league,c,state,ids),/locked/);
 state.cards=[];const drawn=swindleDraw(league,c,state,ids,[],()=>0.5);
 assert.deepEqual(drawn.swindleDraw.map(g=>g.playerIds.length),[3,3]);
 assert.ok(drawn.swindleDraw.every(g=>g.captainId===g.playerIds[0]));
 assert.match(swindleStartError(c,state,ids.slice(0,3)),/draw/);
 assert.equal(swindleStartError(drawn,{...state,comps:[drawn]},drawn.swindleDraw[0].playerIds),null);
 assert.match(swindleStartError(drawn,state,[ids[0]]),/drawn/);
});
test('handicap carryover is local; card snapshots, ordinary leagues and profiles are preserved',()=>{
 const {league,c,state}=fixture();const next={...c,id:'c2',starts:'2026-02-01',status:'scheduled'};state.comps.push(next);
 const original=structuredClone(state);
 assert.equal(swindleHistory(league,state).events[0].active,true);
 assert.equal(swindleCardHandicap(next,state,'p0'),-3);
 assert.equal(scoreCard({...state.cards[0],playingHandicap:undefined},next,state).playingHandicap,-3);
 assert.equal(scoreCard(state.cards[0],next,state).playingHandicap,0);
 assert.equal(scoreCard({...state.cards[0],playingHandicap:undefined},{...next,leagueId:'other'},state).playingHandicap,0);
 assert.deepEqual(state,original);
 c.swindleGuestIds=['p0'];
 assert.equal(swindleCardHandicap(c,{...state},'p0'),-3);
 assert.equal(swindleHistory(league,state).offsets.p0,undefined);
 assert.equal(swindleStandings(league,state).tables.overall.find(r=>r.playerId==='p0').played,0);
});
test('partial, unsubmitted and duplicate cards, embargoes and cancelled events cannot award prematurely',()=>{
 const {league,c,state}=fixture();state.cards.push({...state.cards[0],id:'duplicate'});
 assert.equal(swindleHistory(league,state).events[0].rows.filter(r=>r.playerId==='p0').length,1);
 state.cards=state.cards.filter(c=>c.id!=='duplicate');state.cards[0].submitted=false;
 assert.equal(swindleHistory(league,state).events[0].active,false);
 state.cards[0].submitted=true;state.cards[0].gross[17]='';
 assert.equal(swindleHistory(league,state).events[0].active,false);
 state.cards[0].gross[17]=4;c.resultsEmbargo={enabled:true,releaseAt:'2099-01-01'};
 assert.deepEqual(swindleHistory(league,state).events[0].awards,[]);
 c.status='cancelled';assert.deepEqual(swindleMoneyLedger(league,state).charges,[]);
});
test('blob fines include explicit N/R but exclude automatic unplayed closure holes',()=>{
 const {league,state}=fixture();state.cards[0].gross[0]=0;state.cards[0].gross[1]=0;state.cards[0].generatedNoReturnHoles=[1];
 assert.equal(swindleHistory(league,state).events[0].rows.find(r=>r.playerId==='p0').blobs,1);
});
test('money accrual, partial receipts, payments, overpayments and private My Money reconcile after corrections',()=>{
 const {league,state}=fixture();const first=swindleMoneyLedger(league,state);
 assert.equal(first.charges[0].amountPence,1500);assert.equal(first.funds.seasonPence,300);assert.equal(first.funds.holeInOnePence,300);assert.equal(first.funds.charityPence,2400);
 assert.equal(first.prizes.reduce((n,p)=>n+p.amountPence,0),3600);
 const t=swindleTransaction({id:'paid',type:'payment',playerId:'p0',amountPence:1800,description:'Winner paid',recordedBy:'p0'});
 league.swindleTransactionsById={paid:t,receipt:swindleTransaction({id:'receipt',type:'receipt',playerId:'p0',amountPence:1500,description:'Paid in',recordedBy:'p0'})};
 assert.equal(swindleMoneyLedger(league,state).bankPence,-300);
 state.cards=state.cards.map((card,i)=>({...card,gross:i===0?Array(18).fill(10):Array.from({length:18},(_,h)=>h<i?5:4)}));
 assert.equal(swindleMoneyLedger(league,state).balances.find(r=>r.playerId==='p0').overpaidPence,1800);
 assert.deepEqual(league.swindleTransactionsById.paid,t);
 assert.equal(playerMoneySummaries(state,'p0')[0].paidPence,1800);
});
test('Swindle rules reject invalid allocations and transactions survive record save/reopen',()=>{
 assert.deepEqual(validateSwindleRules(r),r);
 for(const patch of [{firstEntryPence:700},{frontPercent:26},{allowance:101},{bestCount:0},{winnerCut:0.5},{blobPence:NaN},{maxGuests:-1}])assert.throws(()=>validateSwindleRules({...r,...patch}));
 assert.throws(()=>swindleTransaction({id:'x',type:'payment',amountPence:1.2}),/valid/);
 const {league,state}=fixture();league.swindleTransactionsById={a:swindleTransaction({id:'a',type:'expense',amountPence:100,description:'Prize donation',recordedBy:'p0',fund:'season'})};
 const restored=applyRecordSnapshot(state,toRecordSnapshot(state));
 assert.deepEqual(restored.leagues[0].swindleTransactionsById,league.swindleTransactionsById);
 assert.deepEqual(restored.cards,state.cards);
});
test('existing results, payouts and eligible roster use Swindle rules',()=>{
 const {league,state,c}=fixture();
 assert.equal(seasonStandings(league,state).bestCount,8);assert.equal(seasonStandings(league,state).rows[0].total,36);
 assert.deepEqual(leaderboardPayoutLines(c,state),[]);
 assert.equal(competitionPlayingRosterError({...c,swindlePlayerIds:ids.slice(0,5)},state,['p5']),'Choose only eligible golfers assigned to this competition.');
});
// Private source data is supplied locally, never committed to a public repository.
const workbook=process.env.SWINDLE_WORKBOOK_FIXTURE?JSON.parse(readFileSync(process.env.SWINDLE_WORKBOOK_FIXTURE)):null;
test('private spreadsheet: numeric best-eight and blob totals reconcile, with source errors reported', {skip:!workbook},()=>{
 const result=verifySwindleWorkbook(workbook);
 assert.ok(result.checked.weekly>0);assert.ok(result.checked.season>0);assert.ok(result.checked.blobs>0);
 assert.equal(result.differences.filter(d=>d.field.endsWith('Best8')&&typeof d.workbook==='number').length,0);
 assert.equal(result.differences.filter(d=>d.field==='blobTotal').length,0);
});
test('private spreadsheet: blob fines and year-end fund arithmetic reconcile', {skip:!workbook},()=>{
 const blobs=workbook.players.reduce((n,p)=>n+p.blobEntries.reduce((a,b)=>a+(b||0),0),workbook.unnamedBlobCount),f=workbook.funds;
 assert.equal(blobs,f.blobs);assert.equal(blobs*50,f.blobFinesPence);
 assert.equal(f.blobFinesPence+f.subscriptionsPence+f.joiningPence+f.charityPence,f.celebrationPence);
 assert.equal(f.celebrationPence-f.charityExpensePence-f.prizeExpensePence,f.remainingPence);
});

test('randomise pre-creates scorecard groups, replaces attendance and versions each confirmed draw',()=>{
 const {league,c,state}=fixture();state.cards=[];
 c.entries=[...ids,'not-playing'];
 const before=structuredClone(c),draw=swindleDraw(league,c,state,ids,[],()=>.25);
 assert.deepEqual(c,before);
 assert.deepEqual(draw.entries,ids);
 assert.deepEqual(draw.roundGroups.map(g=>g.playerIds),draw.swindleDraw.map(g=>g.playerIds));
 assert.ok(draw.roundGroups.every(g=>g.planned&&!g.startedAt));
 assert.match(draw.swindleDrawRevision,/^[a-f0-9-]{36}$/);
 assert.notEqual(swindleDraw(league,draw,state,ids,[],()=>.25).swindleDrawRevision,draw.swindleDrawRevision);
});

test('draw order remains numbered in email drafts without alphabetical sorting or captain instructions',()=>{
 const {c,state}=fixture();state.players[0].name='Zed';state.players[1].name='Amy';
 const mail=decodeURIComponent(swindleDrawEmail(c,{playerIds:['p0','p1']},state));
 assert.ok(mail.includes('1. Zed\n2. Amy'));assert.ok(!mail.includes('Captain'));
});
