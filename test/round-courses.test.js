import test from 'node:test';
import assert from 'node:assert/strict';
import {resolveRoundCourses,resizeRoundCourses,snapshotRoundConfig,roundLabel} from '../src/roundCourses.js';
import {competitionCourse} from '../src/competitionCourse.js';
import {scoreCard,playingHandicap} from '../src/scoring.js';
import {createTeamEvent,manageTeamEvent,teamEventSessionDraft} from '../src/teamEvent.js';
import {templateById,validateBuilderSetup,builderScoringFormats} from '../src/competitionBuilder.js';
import {seasonRules,seasonStandings,applySeasonProgression,leagueCompetitionPreset} from '../src/seasonCompetition.js';
import {toRecordSnapshot} from '../src/recordModel.js';
import {competitionSetupSummary} from '../src/competitionSummary.js';

const holes=Array.from({length:18},(_,i)=>({n:i+1,par:4,si:i+1,yards:320+i}));
const tee=(name,rating=72,slope=113)=>({id:name,name,rating,slope,yards:6000,holes:structuredClone(holes)});
const courses=[{id:'a',name:'Course A',tees:[tee('Yellow'),tee('White',74,140)]},{id:'b',name:'Course B',tees:[tee('Green',70,120)]}];
const players=Array.from({length:8},(_,i)=>({id:`p${i}`,name:`Player ${i}`,hi:10+i}));
const state={courses,players,cards:[],comps:[],leagues:[],societies:[{id:'g',ownerId:'p0',members:players.map(p=>p.id)}]};
const selections=[{course:'a',tee:'Yellow'},{course:'b',tee:'Green'},{course:'a',tee:'White'}];
const venues=()=>snapshotRoundConfig({sameCourse:false,rounds:selections},3,null,state);
const setup=()=>({societyId:'g',courseId:'a',teeName:'Yellow',entrantIds:players.map(p=>p.id),assignments:players.map((p,i)=>({playerId:p.id,side:i<4?'A':'B'})),roundCourses:venues()});

test('one venue resolves without changing single-round behaviour',()=>{
 const [v]=resolveRoundCourses(null,1,selections[0],state);
 assert.equal(v.courseSnapshot.name,'Course A');assert.equal(v.tee,'Yellow');
 assert.equal(competitionCourse(v,{}).fromSnapshot,true);
});
test('same-course rounds own independent complete copies',()=>{
 const list=resolveRoundCourses({sameCourse:true,rounds:resizeRoundCourses([],4,selections[0])},4,null,state);
 assert.equal(list.length,4);assert.deepEqual(list[0],list[3]);
 list[0].courseSnapshot.tee.holes[0].par=5;assert.equal(list[1].courseSnapshot.tee.holes[0].par,4);
});
test('mixed courses and different tees survive serialization without a library',()=>{
 const config=JSON.parse(JSON.stringify(venues()));
 const list=resolveRoundCourses(config,3,null,{courses:[]});
 assert.deepEqual(list.map(v=>[v.course,v.tee]),selections.map(v=>[v.course,v.tee]));
 assert.deepEqual(list.map(v=>v.courseSnapshot.tee.slope),[113,120,140]);
 assert.equal(list[0].courseSnapshot.tee.holes[1].yards,321);
});
test('missing, invalid, mismatched or incomplete venues block generation',()=>{
 for(const rounds of [[selections[0]], [selections[0],{course:'a',tee:'Green'},selections[2]], [selections[0],{},selections[2]]])
  assert.throws(()=>resolveRoundCourses({sameCourse:false,rounds},3,null,state));
 const broken=structuredClone(state);broken.courses[0].tees[0].holes[1].si=1;
 assert.throws(()=>resolveRoundCourses(null,1,selections[0],broken),/Round 1/);
});
test('adding, removing and toggling preserves individually selected venues',()=>{
 const original=venues();let rounds=resizeRoundCourses(original.rounds,4,original.rounds.at(-1));
 assert.equal(rounds[3].tee,'White');rounds.splice(1,1);
 assert.deepEqual(resolveRoundCourses({sameCourse:false,rounds},3,null,{}).map(v=>v.tee),['Yellow','White','White']);
 const same=resolveRoundCourses({...original,sameCourse:true},3,null,{});assert.ok(same.every(v=>v.tee==='Yellow'));
 assert.equal(resolveRoundCourses(original,3,null,{})[1].tee,'Green');
 assert.throws(()=>resizeRoundCourses([],0));assert.throws(()=>resizeRoundCourses([],53));
});
test('per-round ratings and slope produce independently calculated handicaps',()=>{
 const list=resolveRoundCourses(venues(),3,null,{});
 assert.deepEqual(list.map(v=>playingHandicap(10,v.courseSnapshot.tee,72,95)),[10,8,14]);
 const rows=list.map((v,i)=>{const c={...v,id:`c${i}`,format:'stableford',handicapAllowance:95};return scoreCard({playerId:'p0',compId:c.id,gross:Array(18).fill(4)},c,{players,courses:[]})});
 assert.deepEqual(rows.map(r=>r.points),[46,44,50]);
});
for(const format of ['stableford','4bbb-stableford','best2'])test(`${format} season combines different venues without changing scoring`,()=>{
 const comps=resolveRoundCourses(venues(),3,null,{}).map((v,i)=>({...v,id:`c${i}`,leagueId:'l',format,status:'completed',starts:`2026-01-0${i+1}`,handicapAllowance:95,
  pairs:[{id:'pair',ids:['p0','p1']}],roundGroups:[{id:'team',playerIds:['p0','p1'],submitted:true}]}));
 const cards=comps.flatMap(c=>players.slice(0,2).map(p=>({id:c.id+p.id,compId:c.id,playerId:p.id,gross:Array(18).fill(4),submitted:true})));
 const league={id:'l',seasonRules:seasonRules('golf-tour'),oomSettings:{bestCount:2}};
 const result=seasonStandings(league,{...state,courses:[],comps,cards});
 assert.equal(result.events.length,3);assert.ok(result.rows.length);assert.equal(result.rows[0].countingCompetitionIds.length,2);
 assert.ok(comps.every(c=>c.format===format));
});
test('cut progression preserves the following round course snapshot and scored history',()=>{
 const config=venues(),comps=config.rounds.map((v,i)=>({...v,id:`c${i}`,leagueId:'l',format:'gross-stroke',status:i<2?'completed':'scheduled',starts:`2026-01-0${i+1}`}));
 const cards=comps.slice(0,2).flatMap(c=>players.map((p,i)=>({id:c.id+p.id,compId:c.id,playerId:p.id,gross:Array(18).fill(4+i),submitted:true})));
 const league={id:'l',seasonRules:seasonRules('the-open',{cut:{afterRound:2,fieldSize:2,includeTies:false}})};
 const input={...state,comps,cards},before=structuredClone(input);const result=applySeasonProgression(league,input);
 assert.deepEqual(result.comps[2].entries,['p0','p1']);assert.deepEqual(result.comps[2].courseSnapshot,config.rounds[2].courseSnapshot);
 assert.deepEqual(input,before);assert.deepEqual(result.cards,input.cards);assert.equal(result.comps[0],input.comps[0]);
});
test('Ryder sessions generate matches with their own saved venue',()=>{
 const created=createTeamEvent({template:templateById('ryder-solheim-cup'),setup:setup(),state,createdBy:'p0'});
 for(const [i,session] of created.record.teamEvent.sessions.entries()){
  const matches=created.competitions.filter(c=>created.record.teamEvent.fixtures.find(f=>f.competitionId===c.id)?.sessionId===session.id);
  assert.ok(matches.length);assert.ok(matches.every(c=>c.course===selections[i].course&&c.tee===selections[i].tee));
 }
});
test('editing and reordering draft sessions retains their individual venues',()=>{
 const created=createTeamEvent({template:templateById('ryder-solheim-cup'),setup:setup(),state,createdBy:'p0'});
 const record=created.record;const input={...state,leagues:[record],comps:created.competitions};
 const sessions=record.teamEvent.sessions.map(s=>({...s,formatId:s.format==='matchplay'?'singles':s.format==='foursomes-match'?'foursomes':'fourball',lineups:teamEventSessionDraft(record,s.id,input)})).reverse();
 const result=manageTeamEvent(input,record.id,'p0',{sessions,expectedUpdatedAt:record.updatedAt},new Date('2026-12-02'));
 const next=result.leagues.find(l=>l.id===record.id);
 assert.equal(next.teamEvent.sessions[0].tee,'White');
 for(const fixture of next.teamEvent.fixtures){const c=result.comps.find(c=>c.id===fixture.competitionId),s=next.teamEvent.sessions.find(s=>s.id===fixture.sessionId);assert.equal(c.tee,s.tee)}
});
test('league presets and persisted record payload keep the complete venue plan',()=>{
 const league={id:'l',societyId:'g',roundCourses:venues(),memberIds:players.map(p=>p.id)};
 assert.deepEqual(leagueCompetitionPreset(league).roundCourses,league.roundCourses);
 const snapshot=toRecordSnapshot({...state,leagues:[league]},{userId:'p0'});
 assert.deepEqual(snapshot.leagues[0].roundCourses,league.roundCourses);
});
test('exported rules list actual round courses and tees',()=>{
 const league={id:'l',societyId:'g',builderTemplateId:'golf-tour',name:'Tour',memberIds:[],roundCourses:venues()};
 const text=competitionSetupSummary(league,state);
 for(const phrase of ['Day 1 – Round 1','Day 3 – Round 3','Course A','Course B','Yellow','Green','White'])assert.ok(text.includes(phrase));
 assert.equal(roundLabel('winter-league-farthingstone',0),'Week 1');
});
test('new Winter League setup remains Individual Stableford for the established team engine',()=>{
 const issues=validateBuilderSetup({template:templateById('winter-league-farthingstone'),entrantIds:['p0','p1'],courseId:'a',teeName:'Yellow',audience:'pairs',format:'stableford',state});
 assert.ok(!issues.some(i=>i.level==='red'));
});

test('championships offer gross and nett stroke play and reject other scoring methods',()=>{
 for(const id of ['club-championship','the-open']){
  assert.deepEqual(builderScoringFormats('individual',id).map(f=>f.id),['stroke','gross-stroke']);
  assert.ok(validateBuilderSetup({template:templateById(id),entrantIds:['p0','p1'],courseId:'a',teeName:'Yellow',audience:'individual',format:'stableford',state}).some(i=>i.code==='format'));
 }
});
test('team-event generation can consume saved venues without a local course library',()=>{
 const created=createTeamEvent({template:templateById('ryder-solheim-cup'),setup:setup(),state:{...state,courses:[]},createdBy:'p0'});
 assert.equal(created.competitions.at(-1).tee,'White');
});
