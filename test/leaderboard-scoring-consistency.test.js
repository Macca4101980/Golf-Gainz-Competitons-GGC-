import test from 'node:test';
import assert from 'node:assert/strict';
import {buildCourseSnapshot,competitionCourse} from '../src/competitionCourse.js';
import {FORMAT_RULES,scoreCard,pairScore} from '../src/scoring.js';
import {groupLeaderboard} from '../src/groupScoring.js';
import {buildPublicLeaderboard,buildPublicLeagueLeaderboard} from '../src/publicLeaderboard.js';
import {buildRoundTotals} from '../src/roundTotals.js';
import {leagueDisplayTable} from '../src/leagueDisplay.js';
import {winterLeagueTable} from '../src/winterLeague.js';
import {maskLeaderboardCard,maskLeaderboardCompetition} from '../src/leaderboardVisibility.js';

const holes=Array.from({length:18},(_,i)=>({n:i+1,par:4,si:i+1}));
const course={id:'course',name:'Snapshot course',tees:[{name:'Green',slope:113,rating:72,holes},{name:'Yellow',slope:113,rating:90,holes:holes.map(h=>({...h,par:5}))}]};
function fixture(format='stableford'){
 const c={id:'c',format,course:'course',tee:'Green',holesMode:'18',handicapAllowance:100,status:'completed',starts:'2026-12-01',ends:'2026-12-02',courseSnapshot:structuredClone(course),entries:['a','b','c','d'],pairs:[{id:'ab',ids:['a','b']},{id:'cd',ids:['c','d']}],roundGroups:[{id:'ab',playerIds:['a','b'],teamGross:Array(18).fill(4)},{id:'cd',playerIds:['c','d'],teamGross:Array(18).fill(5)}]};
 const state={players:['a','b','c','d'].map(id=>({id,name:id,hi:0})),courses:[],leagues:[],comps:[c],cards:['a','b','c','d'].map((id,i)=>({id:'card-'+id,compId:'c',playerId:id,courseId:'course',tee:'Green',playingHandicap:0,courseHandicap:0,gross:Array(18).fill(i<2?4:5),submitted:true}))};
 return{c,state};
}

test('legacy snapshots resolve holes, slope and par without the owner course library',()=>{
 const{c,state}=fixture(),before=structuredClone(c);
 assert.equal(competitionCourse(c,state).fromSnapshot,true);
 assert.equal(competitionCourse(c,state).par,72);
 assert.equal(scoreCard(state.cards[0],c,state).points,36);
 state.courses=[{...course,tees:[{...course.tees[0],holes:holes.map(h=>({...h,par:6})),slope:155}]}];
 assert.equal(scoreCard(state.cards[0],c,state).points,36);
 assert.deepEqual(c,before);
 const resolved=competitionCourse(c,state);resolved.holes[0].par=9;
 assert.equal(c.courseSnapshot.tees[0].holes[0].par,4);
});

test('legacy multiple tees use each card tee and cannot borrow a different course snapshot',()=>{
 const{c,state}=fixture(),card={...state.cards[0],tee:'Yellow'};
 assert.equal(competitionCourse(c,state,card).par,90);
 assert.equal(scoreCard(card,c,state).points,54);
 state.courses=[{id:'away',tees:[{name:'Red',holes:holes.map(h=>({...h,par:3})),slope:113,rating:54}]}];
 assert.equal(competitionCourse(c,state,{...card,courseId:'away',tee:'Red'}).par,54);
 assert.equal(competitionCourse(c,state,{...card,tee:'Unknown'}).holes.length,0);
});

test('modern single-tee snapshots and legacy snapshots give identical public boards across every verified format',()=>{
 for(const format of Object.keys(FORMAT_RULES).filter(f=>FORMAT_RULES[f].verified)){
  const{c,state}=fixture(format);
  if(['matchplay','nassau'].includes(format)){c.entries=['a','b'];state.cards=state.cards.slice(0,2)}
  if(format==='sixes')state.cards=state.cards.slice(0,3);
  if(format==='blind-pairs')c.blindDraw={pairs:[['a','b'],['c','d']]};
  const before=structuredClone(state),legacy=buildPublicLeaderboard(c,state);
  const modern=buildPublicLeaderboard({...c,courseSnapshot:buildCourseSnapshot(course,'Green')},state);
  assert.deepEqual(legacy,modern,format);
  assert.ok(legacy.rows.length>0,format);
  assert.deepEqual(state,before,format);
 }
});

test('team Stableford and scramble calculations honour locked starting indexes after profile changes',()=>{
 for(const format of ['best1','scramble']){
  const{c,state}=fixture(format);c.handicapSnapshot={a:18,b:0,c:0,d:0};
  state.cards.forEach(card=>{delete card.playingHandicap;delete card.courseHandicap});
  const before=groupLeaderboard(c,state);
  state.players[0].hi=36;
  assert.deepEqual(groupLeaderboard(c,state),before,format);
 }
});

for(const [format,extra,expected] of [
 ['par-bogey',{},'-1'],['modified-stableford',{},'-3 pts'],
 ['modified-stableford',{modifiedPoints:{double:-5}},'-5 pts'],
 ['max-score',{maxScoreMode:'double-par'},'76 net'],
 ['max-score',{maxScoreMode:'net-double-bogey'},'74 net'],
 ['max-score',{maxScoreMode:'fixed',maxScore:7},'75 net']
])test(`${format} N/R agrees across score engine, card footer and public board (${expected})`,()=>{
 const{c,state}=fixture(format);Object.assign(c,extra);state.cards[0].gross[0]=0;
 const core=scoreCard(state.cards[0],c,state),board=buildPublicLeaderboard(c,state);
 const footer=buildRoundTotals(c,state,['a']).individuals[0].scores[0];
 assert.equal(footer.text,expected);
 assert.equal(board.rows.find(r=>r.memberIds[0]==='a').result,expected);
 assert.equal(core.complete,18);
 assert.equal(footer.result.rankValue,core.rankValue);
});

test('stroke-pair N/R cannot look like a winning low score or disagree with the footer',()=>{
 for(const format of ['4bbb-stroke','aggregate-stroke']){
  const{c,state}=fixture(format);state.cards[0].gross[0]=0;
  if(format==='4bbb-stroke')state.cards[1].gross[0]=0;
  const pair=pairScore(c.pairs[0],c,state),board=buildPublicLeaderboard(c,state);
  assert.equal(pair.noReturn,true,format);assert.equal(pair.rankValue,Infinity,format);
  assert.equal(board.rows.at(-1).result,'N/R',format);
  assert.equal(buildRoundTotals(c,state,['a','b']).teams[0].scores[0].text,'N/R',format);
 }
 const{c,state}=fixture('4bbb-stroke');state.cards[0].gross[0]=0;
 assert.equal(pairScore(c.pairs[0],c,state).noReturn,false);
 assert.equal(pairScore(c.pairs[0],c,state).net,72);
});

test('aggregate stroke holes wait for both partners instead of counting one card as the full pair',()=>{
 const{c,state}=fixture('aggregate-stroke');state.cards[1].gross[0]='';
 const result=pairScore(c.pairs[0],c,state);
 assert.equal(result.complete,17);assert.equal(result.net,136);
});

test('Eclectic completed rounds cannot leak hidden final holes into provisional leaderboards',()=>{
 const{c,state}=fixture('eclectic');c.resultsEmbargo={enabled:true,releaseAt:'2026-12-10',visibleThroughHole:15};
 state.cards[0].eclecticRounds=[{gross:Array(18).fill(4)}];state.cards[0].gross=Array(18).fill('');
 const at=Date.parse('2026-12-05'),before=structuredClone(state);
 const first=buildPublicLeaderboard(c,state,at).rows.find(r=>r.memberIds[0]==='a');
 assert.equal(first.complete,15);assert.equal(first.result,'60 gross');
 state.cards[0].eclecticRounds[0].gross[17]=1;
 assert.deepEqual(buildPublicLeaderboard(c,state,at).rows.find(r=>r.memberIds[0]==='a'),first);
 assert.equal(buildPublicLeaderboard(c,state,Date.parse('2026-12-11')).rows.find(r=>r.memberIds[0]==='a').result,'69 gross');
 assert.deepEqual(before.cards[0].eclecticRounds[0].gross,Array(18).fill(4));
 assert.equal(state.cards[0].eclecticRounds[0].gross[17],1);
});

test('private and public shared-ball leaderboards mask the same team holes without changing stored scores',()=>{
 for(const format of ['scramble','foursomes','greensomes','pairs-scramble']){
  const{c,state}=fixture(format);c.resultsEmbargo={enabled:true,releaseAt:'2026-12-10',visibleThroughHole:15};
  const before=structuredClone(state),masked=maskLeaderboardCompetition(c,15),rows=groupLeaderboard(masked,state);
  assert.equal(rows[0].complete,15,format);
  assert.equal(rows[0].net,60,format);
  assert.equal(buildPublicLeaderboard(c,state,Date.parse('2026-12-05')).rows[0].result,['scramble','pairs-scramble'].includes(format)?'E nett to par':'60 net',format);
  assert.deepEqual(state,before,format);
 }
 const{state}=fixture('eclectic');state.cards[0].eclecticRounds=[{gross:Array(18).fill(4)}];
 const card=maskLeaderboardCard(state.cards[0],0);
 assert.ok(card.gross.every(g=>g===''));
 assert.ok(card.eclecticRounds[0].gross.every(g=>g===''));
 assert.ok(state.cards[0].gross.every(g=>g===4));
});

test('a stored final Flag result is withheld until the full-score release',()=>{
 const{c,state}=fixture('flag');c.resultsEmbargo={enabled:true,releaseAt:'2026-12-10',visibleThroughHole:15};
 state.cards[0].flagResult={completed18:true,strokesLeft:7,hole:18};
 const before=structuredClone(state);
 assert.equal(buildPublicLeaderboard(c,state,Date.parse('2026-12-05')).rows.find(r=>r.memberIds[0]==='a').result,'Flag result needed');
 assert.equal(buildPublicLeaderboard(c,state,Date.parse('2026-12-11')).rows.find(r=>r.memberIds[0]==='a').result,'18 finished · 7 left');
 assert.deepEqual(state,before);
});

test('a future provisional week cannot replace accumulated cuts with a single weekly cut',()=>{
 const{c,state}=fixture();
 const league={id:'league',name:'QA',teams:[{id:'ab',name:'AB',memberIds:['a','b']}],startingHandicaps:{a:0,b:0},handicapSettings:{target:36,cutPerPoint:1,teamAdjustment:'split'}};
 state.leagues=[league];state.comps=[40,42,null].map((points,i)=>({...c,id:'w'+i,leagueId:league.id,starts:`2026-12-0${i+1}`,historicalTeamScores:points==null?undefined:{ab:points},resultsEmbargo:i===2?{enabled:true,releaseAt:'2026-12-10',visibleThroughHole:15}:null}));state.cards=[];
 const at=Date.parse('2026-12-05'),display=leagueDisplayTable(league,state,at);
 assert.equal(display.table[0].finalCut,5);
 assert.equal(buildPublicLeagueLeaderboard(league,state,at).rows[0].cut,5);
 state.cards=[{...fixture().state.cards[0],compId:'w2',gross:Array(18).fill(2)}];
 const engine=winterLeagueTable(league,state,new Date(at)),provisional=leagueDisplayTable(league,state,at);
 assert.equal(provisional.table[0].finalCut,engine.table[0].finalCut);
 assert.equal(provisional.table[0].provisionalCut,true);
 assert.deepEqual(provisional.table[0].weeks.map(w=>w.playerHandicaps),engine.table[0].weeks.map(w=>w.playerHandicaps));
});

test('packaged public and progression engines agree with the app on snapshot and N/R fixes',async()=>{
 const edge=await import('../supabase/functions/beta12-public-leaderboard/publicLeaderboard.js');
 const progress=await import('../supabase/functions/ggc-competition-progress/scoring.js');
 for(const format of ['stableford','par-bogey','modified-stableford','max-score','4bbb-stroke','aggregate-stroke','eclectic','scramble']){
  const{c,state}=fixture(format);state.cards[0].gross[0]=0;state.cards[1].gross[0]=0;
  if(format==='eclectic')state.cards[0].eclecticRounds=[{gross:Array(18).fill(3)}];
  assert.deepEqual(edge.buildPublicLeaderboard(c,state),buildPublicLeaderboard(c,state),format);
  assert.deepEqual(progress.scoreCard(state.cards[0],c,state),scoreCard(state.cards[0],c,state),format);
 }
});

import {configureResultsRelease,releaseFullResults} from '../src/fullResultsRelease.js';
import {publicVisibility,visibleHoleNumbers,competitionHoleNumbers} from '../src/resultVisibility.js';
import {buildPublicLeaderboard as edgeBoard} from '../supabase/functions/beta12-public-leaderboard/publicLeaderboard.js';
const embargoAt=Date.parse('2026-12-04T10:00Z'),releaseAt=Date.parse('2026-12-05T18:00Z');
for(const format of Object.keys(FORMAT_RULES).filter(f=>FORMAT_RULES[f].verified)){
 test(format+': exact selected holes hidden in app and shared results until scheduled/manual release',()=>{
  const {c,state}=fixture(format);
  if(['matchplay','nassau'].includes(format)){c.entries=['a','b'];state.cards=state.cards.slice(0,2)}
  if(format==='sixes'){c.entries=['a','b','c'];state.cards=state.cards.slice(0,3)}
  if(format==='blind-pairs')c.blindDraw={pairs:[['a','b'],['c','d']]};
  if(format==='eclectic')state.cards.forEach(card=>{card.eclecticRounds=[{gross:[...card.gross]}]});
  c.resultsEmbargo=configureResultsRelease(c,'scheduled','2026-12-05T18:00',[1,8,17]);
  const before=structuredClone(state),original=buildPublicLeaderboard(c,state,embargoAt);
  assert.ok(original.rows.length>0,format);
  assert.deepEqual(original.hiddenHoles,[1,8,17]);
  assert.deepEqual(edgeBoard(c,state,embargoAt),original);
  assert.deepEqual(state,before,'read projection must not save changes');
  for(const card of state.cards){
   for(const hole of [1,8,17]){card.gross[hole-1]=1;if(card.eclecticRounds)card.eclecticRounds[0].gross[hole-1]=1;}
  }
  for(const group of c.roundGroups)for(const hole of [1,8,17])group.teamGross[hole-1]=1;
  assert.deepEqual(buildPublicLeaderboard(c,state,embargoAt),original,'hidden scores cannot change published output');
  assert.deepEqual(edgeBoard(c,state,embargoAt),original,'edge parity');
  assert.equal(buildPublicLeaderboard(c,state,releaseAt).provisional,false);
  assert.equal(buildPublicLeaderboard(c,state,releaseAt).hiddenHoles,undefined);
  c.resultsEmbargo=configureResultsRelease(c,'manual',undefined,[1,8,17]);
  assert.deepEqual(buildPublicLeaderboard(c,state,releaseAt),original,'manual mode never auto releases');
  const adminState={...state,societies:[{id:'qa',ownerId:'admin'}]};c.societyId='qa';
  const released=releaseFullResults(adminState,c.id,['admin'],c.resultsEmbargo,new Date(releaseAt));
  assert.equal(released.cards,state.cards);
  assert.equal(released.comps[0].roundGroups,c.roundGroups);
  assert.equal(publicVisibility(released.comps[0],releaseAt).provisional,false);
 });
}
test('9-hole defaults, explicit hole selection and provisional opening time respect actual round holes',()=>{
 for(const [holesMode,length,expected] of [['18',18,[16,17,18]],['front9',18,[7,8,9]],['back9',18,[16,17,18]],['front9',9,[7,8,9]],['18',9,[7,8,9]]]){
  const c={id:'c',starts:'2026-12-01',holesMode,courseSnapshot:{tee:{holes:Array(length).fill({})}}};
  c.resultsEmbargo=configureResultsRelease(c,'manual');
  assert.deepEqual(c.resultsEmbargo.hiddenHoles,expected);
  const v=publicVisibility(c,embargoAt);assert.equal(visibleHoleNumbers(c,v).length,competitionHoleNumbers(c).length-3);
  c.resultsEmbargo.provisionalAt='2026-12-04T11:00Z';assert.equal(publicVisibility(c,embargoAt).visibleThrough,0);
  assert.throws(()=>configureResultsRelease(c,'manual',null,[19]));
  assert.throws(()=>configureResultsRelease(c,'manual',null,[]));
  assert.throws(()=>configureResultsRelease(c,'manual',null,[...competitionHoleNumbers(c)]));
 }
});
test('Winter League weekly and OOM totals ignore any configured hidden holes',()=>{
 const {c,state}=fixture('stableford'),league={id:'wl',teams:[{id:'ab',name:'AB',memberIds:['a','b']},{id:'cd',name:'CD',memberIds:['c','d']}],handicapSettings:{mode:'fixed',allowance:100,bestCount:1}};
 c.leagueId='wl';state.leagues=[league];c.resultsEmbargo=configureResultsRelease(c,'manual',null,[7,8,9]);
 const first=leagueDisplayTable(league,state,embargoAt),weekly=first.weekly[0].rows[0];
 assert.equal(weekly.complete,15);assert.equal(weekly.points,30);assert.equal(first.table[0].total,30);
 for(const card of state.cards)card.gross.splice(6,3,1,1,1);
 assert.deepEqual(leagueDisplayTable(league,state,embargoAt).table,first.table);
 assert.equal(buildPublicLeagueLeaderboard(league,state,embargoAt).rows[0].result,'30 pts');
});
