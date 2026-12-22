import {test} from 'node:test';
import assert from 'node:assert/strict';
import {withPracticeRatings,setPracticeCourse,setCourseHoleCount} from '../src/courseRatingMode.js';
import {courseEntryErrors} from '../src/courseEntry.js';
import {applyCourseOcr} from '../src/courseOcr.js';
import {copyTeeColumn} from '../src/courseTeeCopy.js';
import {buildCourseSnapshot,competitionCourse} from '../src/competitionCourse.js';
import {courseHandicap,playingHandicap,scoreCard} from '../src/scoring.js';
const fixture=(count=18)=>({id:'practice',name:'QA Practice',holeCount:count,entryStatus:'complete',tees:['White','Red'].map((name,i)=>({id:name,name,parsConfirmed:true,rating:count===9?35.2:70.4,slope:125+i,holes:Array.from({length:18},(_,n)=>({n:n+1,par:3+i,si:n+1,yards:100}))}))});
for(const count of [9,18])test(`${count}-hole practice ratings follow each tee par and preserve neutral handicaps`,()=>{
 const original=fixture(count),c=setPracticeCourse(original,true),tee={...c.tees[0],holes:c.tees[0].holes.slice(0,count)};
 assert.equal(c.tees[0].rating,count*3);assert.equal(c.tees[1].rating,count*4);assert.equal(c.tees[0].slope,113);assert.equal(original.tees[0].slope,125);
 const saved={...c,tees:c.tees.map(t=>({...t,holes:t.holes.slice(0,count)}))};assert.deepEqual(courseEntryErrors(saved),[]);
 const reopened=withPracticeRatings(JSON.parse(JSON.stringify(saved)));assert.equal(reopened.ratingStatus,'unrated');assert.equal(reopened.tees[0].rating,count*3);
 const snapshot=buildCourseSnapshot(reopened,'White');assert.equal(snapshot.ratingStatus,'unrated');assert.equal(snapshot.tee.rating,count*3);assert.equal(snapshot.tee.holes.length,count);
 assert.equal(competitionCourse({courseSnapshot:snapshot,tee:'White'},{}).course.ratingStatus,'unrated');
 assert.equal(courseHandicap(18,tee,count*3),count===9?9:18);assert.equal(playingHandicap(18,tee,count*3,100),count===9?9:18);
 const result=scoreCard({playerId:'p',gross:Array(count).fill(3)},{course:'practice',tee:'White',courseSnapshot:snapshot,format:'stableford',handicapAllowance:100},{players:[{id:'p',hi:18}],courses:[]});
 assert.equal(result.playingHandicap,count===9?9:18);assert.equal(result.holes.reduce((sum,h)=>sum+h.shots,0),count===9?9:18);
});
test('manual edits, scans and par copying recalculate assumed ratings independently',()=>{
 let c=setPracticeCourse(fixture(),true);c.tees[0].holes[0].par=5;c=withPracticeRatings(c);assert.equal(c.tees[0].rating,56);assert.equal(c.tees[1].rating,72);
 c=withPracticeRatings(applyCourseOcr(c,{teeIndex:0,field:'par',startHole:1,expected:18,text:Array(18).fill(4).join(' ')}));assert.equal(c.tees[0].rating,72);
 c=withPracticeRatings(copyTeeColumn(c,0,1,'par'));assert.equal(c.tees[1].rating,72);assert.equal(c.tees[1].slope,113);
 c.tees.push({...c.tees[0],id:'new',name:'Blue',slope:'',rating:''});assert.equal(withPracticeRatings(c).tees[2].rating,72);
});
test('hole-count changes exclude hidden holes and discard obsolete published ratings',()=>{
 const c=setPracticeCourse(fixture(),true),nine=setCourseHoleCount(c,9);assert.equal(nine.tees[0].rating,27);assert.equal(nine.tees[1].rating,36);
 assert.equal(setCourseHoleCount(nine,18).tees[0].rating,54);const rated=setPracticeCourse(nine,false);assert.equal(rated.tees[0].rating,'');assert.equal(rated.tees[0].slope,'');assert.equal(rated.ratingStatus,'rated');
});
test('rated courses retain supplied ratings; disabling practice restores published values',()=>{
 const original=fixture();assert.equal(withPracticeRatings(original),original);const restored=setPracticeCourse(setPracticeCourse(original,true),false);assert.equal(restored.tees[0].rating,70.4);assert.equal(restored.tees[0].slope,125);assert.equal(restored.tees[0].publishedRatings,undefined);
 const wrong=setPracticeCourse(original,true);wrong.tees[0].rating=99;assert(courseEntryErrors(wrong).some(e=>e.includes('assumed ratings')));
});
