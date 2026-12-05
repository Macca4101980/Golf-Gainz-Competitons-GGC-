import test from 'node:test';
import assert from 'node:assert/strict';
import {scoreCard,formatLeaderboardResult,compareLeaderboardResults} from '../src/scoring.js';
import {buildPublicLeaderboard} from '../src/publicLeaderboard.js';
const holes=[3,3,4,3,3,3,3,4,3].map((par,i)=>({n:i+1,par,si:[2,7,4,5,9,8,3,6,1][i]}));
const c={id:'medal',format:'stroke',holesMode:'front9',courseSnapshot:{name:'Cocken Lodge',tee:{name:'Yellow',slope:89,rating:28.5,holes}}};
const state={players:[{id:'a',name:'A'},{id:'b',name:'B'}],courses:[],cards:[],leagues:[]};
const result=(gross,extra={})=>scoreCard({playerId:'a',gross,playingHandicap:0,...extra},c,state);
test('medal displays signed score versus par only for scored holes',()=>{
 const r=result([3,4]);assert.equal(r.net,7);assert.equal(r.netToPar,1);assert.equal(formatLeaderboardResult(r,'stroke'),'Gross +1 · Net +1');
 assert.equal(formatLeaderboardResult(result([2,3]),'stroke'),'Gross -1 · Net -1');
 assert.equal(formatLeaderboardResult(result([3,3]),'stroke'),'Gross E · Net E');
 assert.equal(formatLeaderboardResult(result([]),'stroke'),'—');
 assert.equal(formatLeaderboardResult(result([3,0]),'stroke'),'N/R');
});
test('handicap shots and nonconsecutive holes use the actual holes played',()=>{
 const r=result([3,'',3],{playingHandicap:5});assert.equal(r.net,4);assert.equal(r.playedPar,7);assert.equal(formatLeaderboardResult(r,'stroke'),'Gross -1 · Net -3');
 assert.equal(formatLeaderboardResult(r,'gross-stroke'),'Gross -1 · Net -3');
});
test('medal ranking compares relative score across different progress',()=>{
 const ahead=result([2,3,4]);const behind=result([3]);
 assert.ok(ahead.net>behind.net);assert.ok(compareLeaderboardResults(ahead,behind,'stroke')<0);
 assert.ok(compareLeaderboardResults(result([0]),ahead,'stroke')>0);
});
test('public medal leaderboard uses the same display and ordering',()=>{
 const cards=[{playerId:'b',compId:c.id,gross:[3],playingHandicap:0},{playerId:'a',compId:c.id,gross:[2,3,4],playingHandicap:0}];
 const board=buildPublicLeaderboard(c,{...state,cards});
 assert.deepEqual(board.rows.map(r=>[r.memberIds[0],r.result,r.complete]),[['a','Gross -1 · Net -1',3],['b','Gross E · Net E',1]]);
});
test('back nine and full eighteen compare the selected scored holes',()=>{
 const full=Array.from({length:18},(_,i)=>({n:i+1,par:i<9?3:4,si:i+1}));
 const comp={...c,holesMode:'back9',courseSnapshot:{tee:{holes:full,slope:113,rating:63}}};
 const card={playerId:'a',gross:[2,...Array(8).fill(''),3],playingHandicap:0};
 const r=scoreCard(card,comp,state);assert.equal(formatLeaderboardResult(r,'stroke'),'Gross -1 · Net -1');assert.equal(r.complete,1);
 const all=scoreCard(card,{...comp,holesMode:'18'},state);assert.equal(formatLeaderboardResult(all,'stroke'),'Gross -2 · Net -2');
});
