import assert from 'node:assert/strict';
import test from 'node:test';
import {FORMAT_RULES,scoreCard,pairScore,formatResult,holeStrokes,formatLeaderboardResult} from '../src/scoring.js';
import {GROUP_FORMAT_RULES,groupScore,groupLeaderboard,groupDisplayLeaderboard,scrambleTeamHandicap} from '../src/groupScoring.js';
import {groupSubmissionError} from '../src/groupRound.js';
import {buildPublicLeaderboard} from '../src/publicLeaderboard.js';
import {buildPublicLeaderboard as edgeBoard} from '../supabase/functions/beta12-public-leaderboard/publicLeaderboard.js';
import {buildRoundTotals} from '../src/roundTotals.js';
import {buildCourseSnapshot} from '../src/competitionCourse.js';
import {configureResultsRelease} from '../src/fullResultsRelease.js';
import {isEnteredHoleScore,normaliseHoleScoreInput,validHoleScoreInput} from '../src/scoreInput.js';
import {matchPlayResult,nassauResult,splitSixesResult} from '../src/advancedScoring.js';

const formats=Object.keys(FORMAT_RULES).filter(f=>FORMAT_RULES[f].verified);
const now=Date.parse('2026-12-30T12:00:00Z'), modes=['18','front9','back9','native9'], stages=['empty','staggered','full','nr','provisional'];
const findings=[], failures=[], coverage={};
function fixture(format,mode,stage,{handicap=0}={}){
 const n=mode==='native9'?9:18,holes=Array.from({length:n},(_,i)=>({n:i+1,par:4,si:i+1})),tee={id:'tee',name:'Green',rating:n*4,slope:113,holes};
 const course={id:'course',name:'Course QA',holeCount:n,tees:[tee]},holesMode=mode==='native9'?'front9':mode;
 const indices=holes.map((_,i)=>i).filter(i=>holesMode==='front9'?i<9:holesMode==='back9'?i>=9:true);
 const shared=GROUP_FORMAT_RULES[format]?.mode==='team-gross';
 const count=['matchplay','nassau'].includes(format)?2:format==='sixes'?3:GROUP_FORMAT_RULES[format]&&!shared?8:4;
 const ids=Array.from({length:count},(_,i)=>'p'+i),players=ids.map((id,i)=>({id,name:'QA Golfer '+i,hi:handicap}));
 const gross=(i)=>holes.map((_,h)=>!indices.includes(h)||stage==='empty'?'':stage==='staggered'&&indices.indexOf(h)>=[3,5,6,2][i%4]?'':stage==='nr'&&h===indices[0]&&i===0?0:i%2===0?4:5);
 const cards=ids.map((id,i)=>({id:'card-'+id,compId:'c',playerId:id,courseId:'course',tee:'Green',playingHandicap:handicap,courseHandicap:handicap,gross:gross(i),submitted:stage==='full'||stage==='nr'}));
 if(format==='eclectic')cards.forEach((card,i)=>{card.eclecticRounds=[{id:'r1',gross:gross(i)},{id:'r2',gross:gross(i).map((g,j)=>g>0&&j%3===0?g-1:g)}]});
 const groups=shared?[ids.slice(0,2),ids.slice(2,4)]:[ids.slice(0,4),ids.slice(4,8)];
 const c={competitionRulesVersion:2,id:'c',name:'Synthetic '+format,format,course:'course',tee:'Green',holesMode,handicapAllowance:100,status:stage==='full'||stage==='nr'?'completed':'live',starts:'2026-12-29T10:00Z',ends:'2026-12-31T20:00Z',courseSnapshot:buildCourseSnapshot(course,'Green'),entries:ids,pairs:[{id:'a',ids:ids.slice(0,2)},{id:'b',ids:ids.slice(2,4)}],blindDraw:{pairs:[ids.slice(0,2),ids.slice(2,4)]},roundGroups:groups.filter(g=>g.length).map((p,i)=>({id:'team'+i,playerIds:p,teamGross:gross(i),teamPlayingHandicap:handicap,submitted:stage==='full'||stage==='nr'}))};
 if(stage==='provisional'){c.resultsEmbargo=configureResultsRelease(c,'manual',null,indices.slice(2,5).map(i=>i+1));}
 const state={players,courses:[course],comps:[c],cards,leagues:[],societies:[]};return{c,state,indices};
}
function check(name,fn){test(name,fn)}
for(const format of formats){
 coverage[format]={tested:0,errors:0};
 for(const mode of modes)for(const stage of stages){
  try{
   const{c,state,indices}=fixture(format,mode,stage),before=JSON.stringify(state);
   const b=buildPublicLeaderboard(c,state,now),edge=edgeBoard(c,state,now),footer=buildRoundTotals(c,state,c.entries,now);
   assert.deepEqual(b,edge,'app/edge board mismatch');
   assert.equal(JSON.stringify(state),before,'read projections mutated data');
   for(const r of b.rows){assert(Number.isFinite(r.complete)&&r.complete>=0&&r.complete<=indices.length,'invalid public progress');assert.equal(r.totalHoles,indices.length,'wrong total holes');assert(!/NaN|undefined|Infinity/.test(r.result),'invalid result text');}
   for(const row of [...footer.individuals,...footer.teams])for(const s of row.scores){assert(s.entered>=0&&s.entered<=s.total,'invalid footer progress');assert(!/NaN|undefined|Infinity/.test(s.text),'invalid footer text');}
   if(stage==='provisional'){
    const changed=structuredClone(state),cc=changed.comps[0];
    for(const card of changed.cards)for(const h of indices.slice(2,5)){card.gross[h]=1;(card.eclecticRounds||[]).forEach(round=>round.gross[h]=1);}
    for(const g of cc.roundGroups)for(const h of indices.slice(2,5))g.teamGross[h]=1;
    assert.deepEqual(buildPublicLeaderboard(cc,changed,now),b,'hidden scores influenced public result');
   }
  }catch(e){failures.push({format,mode,stage,message:e.message.slice(0,220)});coverage[format].errors++}
  coverage[format].tested++;
 }
}
// deliberately targeted independent scenarios
check('Stableford par round, handicap 0 = 36 points',()=>{const{c,state}=fixture('stableford','18','full');assert.equal(scoreCard(state.cards[0],c,state).points,36)});
check('Stroke par round at handicap 12 = 60 nett',()=>{const{c,state}=fixture('stroke','18','full',{handicap:12});assert.equal(scoreCard(state.cards[0],c,state).net,60)});
check('True aggregate Stableford waits for both partner scores; footer and leaderboard agree',()=>{const{c,state}=fixture('aggregate-stableford','18','staggered');const r=pairScore(c.pairs[0],c,state),footer=buildRoundTotals(c,state,c.entries,now).teams[0].scores.at(-1);assert.equal(r.complete,footer.entered,'leaderboard '+r.complete+' vs footer '+footer.entered);});
check('Medal better-ball excludes an unstarted pair from the top rank',()=>{const{c,state}=fixture('4bbb-stroke','18','full');state.cards[0].gross.fill('');state.cards[1].gross.fill('');const board=buildPublicLeaderboard(c,state,now);assert.notEqual(board.rows[0].complete,0,'unstarted pair ranked first: '+JSON.stringify(board.rows[0]));});
check('Eclectic nett mode labelled nett even when nett equals gross',()=>{const{c,state}=fixture('eclectic','18','full');c.eclecticScoring='net';const r=scoreCard(state.cards[0],c,state);assert.match(formatResult(r,'eclectic'),/net$/,'actual: '+formatResult(r,'eclectic'));});
check('Foursomes partial total uses strokes only on holes played, same as footer',()=>{const{c,state}=fixture('foursomes','18','staggered',{handicap:12});const board=buildPublicLeaderboard(c,state,now),footer=buildRoundTotals(c,state,c.entries,now).teams[0].scores.at(-1);const row=board.rows.find(r=>r.memberIds.includes('p0'));assert.equal(row.result,footer.text);});
check('Foursomes missing saved team handicap falls back to calculated handicap',()=>{const{c,state}=fixture('foursomes','18','full',{handicap:12});let g=c.roundGroups[0];g.teamPlayingHandicap=null;assert.equal(groupScore(g,c,state).teamHandicap,scrambleTeamHandicap(g.playerIds,c,state));});
check('Group N/R entry is visible as N/R in leaderboard, not silently dropped',()=>{const{c,state}=fixture('scramble','18','nr');const b=buildPublicLeaderboard(c,state,now);assert(b.rows.some(r=>r.memberIds.includes('p0')&&r.result==='N/R'),'N/R team absent');});
check('Fractional/Infinity hole strokes cannot be treated as entered',()=>{for(const v of ['1.5','Infinity','1e3'])assert.equal(validHoleScoreInput(v),false,'accepted: '+v)});
check('Selected hidden matchplay holes 7–9 do not hide visible scores 10–18',()=>{const{c,state}=fixture('matchplay','18','full');state.cards.forEach(card=>card.gross.fill(4));c.status='live';c.resultsEmbargo=configureResultsRelease(c,'manual',null,[7,8,9]);const b=buildPublicLeaderboard(c,state,now);assert.equal(b.rows[0].complete,15,'visible progress '+b.rows[0].complete+' / 15');});
check('Nassau public scoreboard shows front/back/overall match, as private card does',()=>{const{c,state}=fixture('nassau','18','full');const b=buildPublicLeaderboard(c,state,now);assert.match(b.rows[0].result,/front.*back.*overall/i,'public only '+b.rows[0].result);});
check('Scratch medal ignores a stale saved playing handicap in displayed net',()=>{const{c,state}=fixture('gross-stroke','18','full',{handicap:12});const r=scoreCard(state.cards[0],c,state);assert.equal(r.gross,r.net,'gross '+r.gross+' vs net '+r.net);});
check('Group combined-points hole completion agrees with required full-team submission',()=>{const{c,state}=fixture('best2','18','staggered');const r=groupScore(c.roundGroups[0],c,state),g=c.roundGroups[0];assert.equal(r.complete,2,'engine counts '+r.complete+' while only two holes have all four scores');});
check('Public skins reports holes compared (not individual card progress)',()=>{const{c,state}=fixture('skins','18','staggered');const b=buildPublicLeaderboard(c,state,now),footer=buildRoundTotals(c,state,c.entries,now);for(const row of b.rows)assert.equal(row.complete,footer.individuals.find(r=>r.id===row.memberIds[0]).scores.at(-1).entered);});
test('All verified formats: four hole selections, five round states, exact shared leaderboard parity and immutable projections',()=>assert.deepEqual(failures,[]));

import {eclecticDailyResult,eclecticDailyLabel} from '../src/eclecticDailyDisplay.js';
import {submitEclecticRound,eclecticBestGross} from '../src/eclectic.js';
import {standaloneLedger} from '../src/competitionMoney.js';
import {leaderboardPayoutLines} from '../src/leaderboardPayouts.js';
for(const mode of ['gross','net'])test('Eclectic '+mode+': pick up preserves previous par, no daily N/R, submission accepted',()=>{
 const {c,state,indices}=fixture('eclectic','18','full');c.eclecticScoring=mode;c.eclecticRounds=3;
 const card={...state.cards[0],eclecticRounds:[{round:1,gross:Array(18).fill(4).map((g,i)=>i===4?3:i===5?0:g)}],gross:Array(18).fill(4).map((g,i)=>i===4||i===5?0:g)};
 const before=structuredClone(card);
 const daily=eclecticDailyResult(card,c,state);
 assert.equal(daily.noReturn,false);assert.equal(daily.pickedUp,2);assert.match(eclecticDailyLabel(daily),/2 picked up · 16 scored/);
 assert.equal(eclecticBestGross(card,18,true,true)[4],3);assert.equal(eclecticBestGross(card,18,true,true)[5],'');
 const next=submitEclecticRound(card,c,indices);
 assert.equal(next.eclecticRounds.length,2);assert.equal(next.eclecticRounds[1].gross[4],0);
 assert.equal(scoreCard(next,c,state).complete,17);assert.equal(scoreCard(next,c,state).holes[4].gross,3);
 assert.deepEqual(card,before);
});
test('Legacy Eclectic calculation remains unchanged, excluding any silent historic payment reinterpretation',()=>{
 const {c,state}=fixture('eclectic','18','full');delete c.competitionRulesVersion;
 const card={...state.cards[0],eclecticRounds:[{gross:Array(18).fill(0)}],gross:Array(18).fill('')};
 assert.equal(scoreCard(card,c,state).complete,18);
});
test('Tied place pots share exactly; reordering cards cannot change winnings',()=>{
 const {c,state}=fixture('stableford','18','full');c.fee=10;c.overallSplit={first:70,second:30,third:0};c.payouts={overall:100};c.resultTiePolicy='share';
 const a=standaloneLedger(c,state,now);const reversed={...state,cards:[...state.cards].reverse()},b=standaloneLedger(c,reversed,now);
 assert.equal(a.won,4000);assert.equal(a.rows.find(r=>r.playerId==='p0').won,2000);assert.equal(a.rows.find(r=>r.playerId==='p2').won,2000);
 assert.deepEqual(a.rows,b.rows);assert.equal(leaderboardPayoutLines(c,state,now).length,2);
});
test('Released but unfinished competition must not announce prize winners',()=>{
 const {c,state}=fixture('stableford','18','staggered');c.fee=10;
 assert.deepEqual(leaderboardPayoutLines(c,state,now),[]);
});
test('Merged and obsolete individual cards do not duplicate leaderboard rows',()=>{
 const {c,state}=fixture('stableford','18','full');
 state.cards[0].updatedAt='2026-12-30T10:00Z';
 state.cards.push({...state.cards[0],id:'old',updatedAt:'2026-12-29T10:00Z',gross:Array(18).fill(1)});
 state.cards.push({...state.cards[0],id:'merged',mergedIntoCardId:state.cards[0].id,gross:Array(18).fill(1)});
 const board=buildPublicLeaderboard(c,state,now);
 assert.equal(board.rows.filter(r=>r.memberIds.includes('p0')).length,1);
 assert.equal(board.rows.find(r=>r.memberIds.includes('p0')).result,'36 pts');
});

test('Completed incomplete cards never win money or show a finishing position',()=>{
 const {c,state}=fixture('stableford','18','full');c.fee=10;
 state.cards[0].gross=Array(18).fill(1);state.cards[0].gross[17]='';
 state.cards[0].generatedNoReturnHoles=[17];
 const b=buildPublicLeaderboard(c,state,now),ledger=standaloneLedger(c,state,now);
 assert.equal(b.rows.find(r=>r.memberIds.includes('p0')).position,null);
 assert.equal(ledger.rows.find(r=>r.playerId==='p0').won,0);
 assert.equal(ledger.rows.find(r=>r.playerId==='p2').won,4000);
});
test('Shared places and countback agree with Money after scorecards are reordered',()=>{
 const {c,state}=fixture('stableford','18','full');c.fee=10;c.overallSplit={first:70,second:30,third:0};
 state.cards[0].gross[0]=3;state.cards[0].gross[17]=5;
 state.cards[2].gross[0]=5;state.cards[2].gross[17]=3;
 for(const policy of ['share','countback']){
  c.resultTiePolicy=policy;
  const board=buildPublicLeaderboard(c,state,now),ledger=standaloneLedger(c,state,now);
  assert.equal(board.rows.find(r=>r.memberIds.includes('p2')).position,1);
  assert.equal(board.rows.find(r=>r.memberIds.includes('p0')).position,policy==='share'?1:2);
  assert.equal(ledger.rows.find(r=>r.playerId==='p2').won,policy==='share'?2000:2800);
 }
});
test('Scramble tied net totals and countback use the same team handicap rule in results and prize ledger',()=>{
 const {c,state}=fixture('scramble','18','full');c.fee=10;c.resultTiePolicy='countback';
 c.roundGroups.forEach(g=>g.teamGross.fill(4));
 c.roundGroups[0].teamGross[0]=3;c.roundGroups[0].teamGross[17]=5;
 c.roundGroups[1].teamGross[0]=5;c.roundGroups[1].teamGross[17]=3;
 const b=buildPublicLeaderboard(c,state,now),ledger=standaloneLedger(c,state,now);
 assert(b.rows[0].memberIds.includes('p2'));assert.equal(ledger.rows.find(r=>r.playerId==='p2').won,2000);
 assert.equal(ledger.rows.find(r=>r.playerId==='p0').won,0);
});
test('Matchplay winner listed first regardless of entrant order',()=>{
 const {c,state}=fixture('matchplay','18','full');c.fee=10;
 state.cards[0].gross.fill(5);state.cards[1].gross.fill(4);
 const b=buildPublicLeaderboard(c,state,now),ledger=standaloneLedger(c,state,now);
 assert.equal(b.rows[0].memberIds[0],'p1');assert.match(b.rows[0].result,/Won 10 & 8/);assert.match(b.rows[1].result,/Lost 10 & 8/);assert.equal(ledger.rows.find(r=>r.playerId==='p1').won,2000);
});
test('Aggregate with only one rostered golfer is not a complete two-ball',()=>{
 const {c,state}=fixture('aggregate-stableford','18','full');
 assert.equal(pairScore({ids:['p0']},c,state).complete,0);
});
test('Better-ball partner pick-up is not a team N/R while partner score is pending',()=>{
 const {c,state}=fixture('4bbb-stroke','18','full');state.cards[0].gross[0]=0;state.cards[1].gross[0]='';
 assert.equal(pairScore(c.pairs[0],c,state).noReturn,false);
 state.cards[1].gross[0]=0;assert.equal(pairScore(c.pairs[0],c,state).noReturn,true);
});
