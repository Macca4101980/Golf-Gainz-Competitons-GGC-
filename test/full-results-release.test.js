import test from 'node:test';
import assert from 'node:assert/strict';
import {updateFullResultsRelease,releaseChangeAcknowledged} from '../src/fullResultsRelease.js';
import {publicVisibility} from '../src/resultVisibility.js';
import {readFileSync} from 'node:fs';

const fixture=()=>({societies:[{id:'group',ownerId:'owner',admins:['admin']}],leagues:[{id:'league',societyId:'group'}],comps:[{
 id:'week',leagueId:'league',societyId:'group',status:'completed',starts:'2026-12-18T06:00:00Z',ends:'2026-12-24T18:00:00Z',
 resultsEmbargo:{enabled:true,provisionalAt:'2026-12-18T06:00:00Z',releaseAt:'2026-12-24T18:00:00.000Z',visibleThroughHole:15,withholdOom:true},
 fee:5,courseSnapshot:{id:'course'},entries:['golfer']
},{id:'other-week',leagueId:'league'}],cards:[{id:'card',compId:'week',gross:Array(18).fill(4),submitted:true}],payments:[{id:'payment'}]});

test('organiser can delay or bring forward the release without changing other data',()=>{
 const state=fixture(),before=structuredClone(state);
 const changed=updateFullResultsRelease(state,'week','admin','2026-12-26T19:00','2026-12-24T18:00');
 assert.deepEqual(state,before);
 const c=changed.comps[0];
 assert.deepEqual(c.resultsEmbargo,{...state.comps[0].resultsEmbargo,releaseAt:'2026-12-26T19:00:00.000Z'});
 assert.deepEqual({...c,resultsEmbargo:state.comps[0].resultsEmbargo,updatedAt:undefined},{...state.comps[0],updatedAt:undefined});
 for(const key of ['cards','payments','leagues','societies'])assert.equal(changed[key],state[key]);
 assert.equal(changed.comps[1],state.comps[1]);
 assert.deepEqual(publicVisibility(c,Date.parse('2026-12-24T18:00Z')),{provisional:true,visibleThrough:15});
 assert.deepEqual(publicVisibility(c,Date.parse('2026-12-26T19:00Z')),{provisional:false,visibleThrough:18});
 const early=updateFullResultsRelease(changed,'week','owner','2026-12-25T09:00','2026-12-26T19:00');
 assert.equal(early.comps[0].resultsEmbargo.releaseAt,'2026-12-25T09:00:00.000Z');
 assert.deepEqual(publicVisibility(early.comps[0],Date.parse('2026-12-25T09:00Z')),{provisional:false,visibleThrough:18});
 assert.equal(JSON.parse(JSON.stringify(early)).comps[0].ends,state.comps[0].ends);
});
test('invalid, non-admin and concurrent edits are rejected',()=>{
 const state=fixture();
 for(const value of ['', '2026-12-17T18:00','2026-12-18T06:00'])assert.throws(()=>updateFullResultsRelease(state,'week','admin',value,'2026-12-24T18:00'));
 assert.throws(()=>updateFullResultsRelease(state,'week','golfer','2026-12-26T19:00','2026-12-24T18:00'),/organisers/);
 const changed=updateFullResultsRelease(state,'week','admin','2026-12-26T19:00','2026-12-24T18:00');
 assert.throws(()=>updateFullResultsRelease(changed,'week','owner','2026-12-27T19:00','2026-12-24T18:00'),/another session/);
});
test('release input and save action are present in the two management routes',()=>{
 const main=readFileSync(new URL('../src/main.jsx',import.meta.url),'utf8');
 const editor=readFileSync(new URL('../src/FullResultsReleaseEditor.jsx',import.meta.url),'utf8');
 const league=readFileSync(new URL('../src/CompetitionGroups.jsx',import.meta.url),'utf8');
 assert.match(main,/<FullResultsReleaseEditor comp=\{liveExisting\}/);
 const schedule=main.indexOf('<h3>ROUND SCHEDULE</h3>'),opening=main.indexOf('Scoring opens<input',schedule),release=main.indexOf('<FullResultsReleaseEditor comp={liveExisting}'),launch=main.indexOf('<h3>COMPETITION LAUNCH</h3>',schedule);
 assert(schedule>=0&&opening>schedule&&release>opening&&release<launch,'Release input belongs in the round schedule next to the scoring dates.');
 assert.doesNotMatch(editor,/className="card"|<h3>/);
 assert.match(main,/updateFullResultsRelease\(state,liveExisting.id,me\?\.id,value,expected\)/);
 assert.match(editor,/type="datetime-local"/);
 assert.match(editor,/SAVE RELEASE TIME/);
 assert.match(league,/className="leagueReleasePicker" aria-label="Full scores release"/);
});

test('only confirms a release when the specific competition embargo is acknowledged',()=>{
 const state=fixture(),next=updateFullResultsRelease(state,'week','admin','2026-12-26T19:00','2026-12-24T18:00');
 assert.equal(releaseChangeAcknowledged({getBaseline:()=>state},next,'week'),false);
 assert.equal(releaseChangeAcknowledged({getBaseline:()=>next},next,'week'),true);
 assert.equal(releaseChangeAcknowledged({getBaseline:()=>null},next,'week'),false);
});

test('manual release is a general competition option; admins see full scores only on private preview',async()=>{
 const {configureResultsRelease,canPreviewResults,releaseFullResults}=await import('../src/fullResultsRelease.js');
 const {maskLeaderboardCompetition}=await import('../src/leaderboardVisibility.js');
 const state=fixture(),comp=state.comps[0];comp.leagueId=null;comp.format='scramble';comp.roundGroups=[{id:'a',teamGross:Array(18).fill(4)}];
 comp.resultsEmbargo=configureResultsRelease(comp,'manual');
 const now=new Date('2026-12-28T15:00:00Z');
 assert.deepEqual(publicVisibility(comp,+now),{provisional:true,visibleThrough:18,hiddenHoles:[16,17,18]});
 assert.equal(canPreviewResults(state,comp,['golfer']),false);
 assert.equal(canPreviewResults(state,comp,['admin']),true);
 assert.equal(canPreviewResults(state,comp,['owner']),true);
 assert.equal(maskLeaderboardCompetition(comp,15).roundGroups[0].teamGross.slice(15).join(''),'');
 assert.deepEqual(comp.roundGroups[0].teamGross,Array(18).fill(4));
 assert.throws(()=>releaseFullResults(state,comp.id,['golfer'],comp.resultsEmbargo,now),/organisers/);
 const next=releaseFullResults(state,comp.id,['admin'],comp.resultsEmbargo,now);
 assert.deepEqual(publicVisibility(next.comps[0],+now),{provisional:false,visibleThrough:18});
 assert.equal(next.cards,state.cards);assert.equal(next.comps[0].roundGroups,comp.roundGroups);
 assert.deepEqual(publicVisibility(comp,+now),{provisional:true,visibleThrough:18,hiddenHoles:[16,17,18]});
});


test('scorecard group leaderboard uses provisional projection without changing saved team or individual scores',async()=>{
 const {projectLeaderboard}=await import('../src/leaderboardVisibility.js');
 const {groupLeaderboard}=await import('../src/groupScoring.js');
 const c={id:'scramble',format:'scramble',course:'course',tee:'White',holesMode:'18',scrambleRanking:'decimal',roundGroups:[{id:'a',playerIds:['a','b'],teamGross:[...Array(15).fill(4),1,1,1],teamPlayingHandicap:0},{id:'b',playerIds:['c','d'],teamGross:[...Array(15).fill(3),9,9,9],teamPlayingHandicap:0}]};
 const state={players:['a','b','c','d'].map(id=>({id,name:id,hi:0})),cards:[{id:'individual',compId:c.id,gross:Array(18).fill(4)}],courses:[{id:'course',tees:[{name:'White',rating:72,slope:113,holes:Array.from({length:18},(_,i)=>({n:i+1,par:4,si:i+1}))}]}]};
 const before=structuredClone({c,state});
 const partial=projectLeaderboard(c,state,15),full=projectLeaderboard(c,state,18);
 assert.deepEqual(groupLeaderboard(partial.competition,partial.state).map(r=>[r.groupId,r.complete,r.gross]),[['b',15,45],['a',15,60]]);
 assert.deepEqual(groupLeaderboard(full.competition,full.state).map(r=>[r.groupId,r.complete,r.gross]),[['a',18,63],['b',18,72]]);
 assert.deepEqual(partial.state.cards[0].gross.slice(15),['','','']);
 assert.deepEqual({c,state},before);
 const scoring=readFileSync(new URL('../src/GroupScoreScreen.jsx',import.meta.url),'utf8');
 assert.match(scoring,/groupDisplayLeaderboard\(leaderboardView.competition,leaderboardView.state,/);
});

test('configuring hidden holes alone preserves cards, round groups, schedules and money; stale/non-admin writes fail',async()=>{
 const {updateResultsReleaseSettings}=await import('../src/fullResultsRelease.js');
 const state=fixture(),c=state.comps[0];
 c.roundGroups=[{id:'x',teamGross:Array(18).fill(4)}];c.roundSchedule=[{id:'day'}];c.fee=8;
 const before=structuredClone(state);
 assert.throws(()=>updateResultsReleaseSettings(state,c.id,['golfer'],'manual',null,[7,8,9],c.resultsEmbargo),/organisers/);
 const next=updateResultsReleaseSettings(state,c.id,['admin'],'manual',null,[7,8,9],c.resultsEmbargo);
 assert.deepEqual(next.comps[0].resultsEmbargo.hiddenHoles,[7,8,9]);
 assert.deepEqual(state,before);
 assert.equal(next.cards,state.cards);assert.equal(next.comps[0].roundGroups,c.roundGroups);assert.equal(next.comps[0].roundSchedule,c.roundSchedule);assert.equal(next.comps[0].fee,c.fee);
 assert.throws(()=>updateResultsReleaseSettings(next,c.id,['admin'],'off',null,[],c.resultsEmbargo),/another session/);
});
