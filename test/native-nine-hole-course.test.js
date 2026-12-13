import {test} from 'node:test';
import assert from 'node:assert/strict';
import {courseEntryErrors,availableStrokeIndexes} from '../src/courseEntry.js';
import {buildCourseSnapshot} from '../src/competitionCourse.js';
import {resolveRoundCourse} from '../src/roundCourses.js';
import {courseHandicap,playingHandicap,holeStrokes,scoreCard} from '../src/scoring.js';
import {groupScore} from '../src/groupScoring.js';
import {matchPlayResult,quotaResult} from '../src/advancedScoring.js';
const holes=Array.from({length:9},(_,i)=>({n:i+1,par:4,si:i+1}));
const tee={id:'t',name:'Yellow',rating:36,slope:113,holes};
const course={id:'nine',name:'Nine',holeCount:9,entryStatus:'complete',tees:[tee]};
const c={id:'comp',course:'nine',tee:'Yellow',holesMode:'front9',format:'stableford',handicapAllowance:100,entries:['p','q']};
const state={courses:[course],players:[{id:'p',hi:18},{id:'q',hi:0}],cards:[{id:'card',compId:'comp',playerId:'p',gross:Array(9).fill(4)},{id:'card2',compId:'comp',playerId:'q',gross:Array(9).fill(4)}]};
test('native nine entry requires only SI 1–9, without ghost holes',()=>{
 assert.deepEqual(courseEntryErrors(course),[]);
 assert.deepEqual(availableStrokeIndexes(holes,8,9),[9]);
 const wrong={...course,tees:[{...tee,holes:holes.map((h,i)=>i===8?{...h,si:18}:h)}]};
 assert(courseEntryErrors(wrong).includes('Yellow: Hole 9: Stroke Index'));
});
test('native nine snapshot, course and playing handicap use a nine-hole rating',()=>{
 assert.equal(buildCourseSnapshot(course,'Yellow').tee.holes.length,9);
 assert.equal(resolveRoundCourse({course:'nine',tee:'Yellow'},state).courseSnapshot.tee.rating,36);
 assert.equal(courseHandicap(18,tee,36),9);
 assert.equal(playingHandicap(18,tee,36,100),9);
 assert.equal(courseHandicap(7.9,tee,36),4);
 const r=scoreCard(state.cards[0],c,state);
 assert.equal(r.complete,9);assert.equal(r.playingHandicap,9);assert.equal(r.points,27);
 assert.equal(r.holes.reduce((sum,h)=>sum+h.shots,0),9);
 assert.equal(holeStrokes(-1,9,9),-1);assert.equal(holeStrokes(-1,1,9),0);
});
test('nine-hole scramble does not halve its nine-hole allowance again',()=>{
 const group={playerIds:['p','p'],teamGross:Array(9).fill(4)};
 const r=groupScore(group,{...c,format:'pairs-scramble'},state);
 assert.equal(r.teamHandicap,5);assert.equal(r.net,31);
});
test('nine-hole matchplay finishes on nine and quota uses nine-hole handicap',()=>{
 const m=matchPlayResult({...c,format:'matchplay'},state);
 assert.equal(m.played,5);assert.equal(m.remaining,4);assert(m.complete);
 const q=quotaResult(state.cards[0],{...c,format:'quota'},state);
 assert.equal(q.quota,9);
});
