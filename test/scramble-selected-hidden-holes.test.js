import test from 'node:test';
import assert from 'node:assert/strict';
import {leaderboardHoleVisibility,projectLeaderboard} from '../src/leaderboardVisibility.js';
import {publicVisibility} from '../src/resultVisibility.js';
import {groupDisplayLeaderboard,groupLeaderboard,groupDisplayResult} from '../src/groupScoring.js';
import {buildPublicLeaderboard} from '../src/publicLeaderboard.js';
import {buildPublicLeaderboard as edgeBoard} from '../supabase/functions/beta12-public-leaderboard/publicLeaderboard.js';
import {planRecordChanges} from '../src/recordChanges.js';
const now=Date.parse('2026-12-28T15:00Z');
function fixture(){
 const holes=Array.from({length:18},(_,i)=>({n:i+1,si:i+1,par:4}));
 const c={id:'c',format:'scramble',status:'live',tee:'Green',holesMode:'18',scrambleRanking:'decimal',courseSnapshot:{tee:{name:'Green',rating:72,slope:113,holes}},resultsEmbargo:{enabled:true,releaseMode:'manual',releaseAt:'9999-12-31T23:59:59.000Z',visibleThroughHole:6,hiddenHoles:[7,8,9]},roundGroups:[{id:'g1',playerIds:['a','b','c'],teamGross:Array(18).fill(4),teamPlayingHandicap:3.4},{id:'g2',playerIds:['d','e','f','g'],teamGross:Array(18).fill(4),teamPlayingHandicap:4.7}]};
 const state={comps:[c],cards:[],players:'abcdefg'.split('').map(id=>({id,name:id,hi:10})),courses:[]};return {c,state};
}
test('hides precisely holes 7, 8 and 9 from private and shared board; 10–18 visible; no save writes',()=>{
 const {c,state}=fixture(),before=structuredClone(state);
 const v=leaderboardHoleVisibility(c,now);assert.deepEqual(v,{provisional:true,visibleThrough:18,hiddenHoles:[7,8,9]});
 assert.deepEqual(publicVisibility(c,now),{provisional:true,visibleThrough:6});
 const projection=projectLeaderboard(c,state,v.visibleThrough,v.hiddenHoles);
 const gross=projection.competition.roundGroups[0].teamGross;
 assert.deepEqual(gross,[...Array(6).fill(4),'','','',...Array(9).fill(4)]);
 const privateRows=groupDisplayLeaderboard(projection.competition,projection.state);
 const publicRows=buildPublicLeaderboard(c,state,now).rows;
 assert.deepEqual(publicRows.map(r=>[r.memberIds,r.complete,r.result]),privateRows.map(r=>[r.playerIds,15,groupDisplayResult(r)+' nett to par']));
 assert.deepEqual(edgeBoard(c,state,now),buildPublicLeaderboard(c,state,now));
 assert.deepEqual(state,before);assert.deepEqual(planRecordChanges(before,state),[]);
 const original=buildPublicLeaderboard(c,state,now);
 for(const g of c.roundGroups)g.teamGross.splice(6,3,1,2,9);
 assert.deepEqual(buildPublicLeaderboard(c,state,now),original);
});
test('manual release restores all scores and final decimal ranking; old cutoff never leaks hidden holes',()=>{
 const {c,state}=fixture(); c.resultsEmbargo.releaseAt=new Date(now).toISOString();
 const v=leaderboardHoleVisibility(c,now);assert.deepEqual(v,{provisional:false,visibleThrough:18});
 assert.deepEqual(buildPublicLeaderboard(c,state,now).rows.map(r=>[r.memberIds,r.result,r.complete]),groupLeaderboard(c,state).map(r=>[r.playerIds,r.net+' net',18]));
 c.resultsEmbargo.releaseAt='9999-12-31T23:59:59.000Z';c.resultsEmbargo.hiddenHoles=[7,19];
 assert.deepEqual(leaderboardHoleVisibility(c,now),{provisional:true,visibleThrough:6});
});
