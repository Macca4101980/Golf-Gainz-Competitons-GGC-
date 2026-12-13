import {test} from 'node:test';import assert from 'node:assert/strict';
import {copyTeeColumn,canCopyTeeColumn} from '../src/courseTeeCopy.js';
const fixture=(count=18)=>({holeCount:count,ocrReviewRequired:true,tees:[{id:'w',name:'White',parsConfirmed:true,rating:70,slope:125,holes:Array.from({length:18},(_,i)=>({n:i+1,par:i%3+3,si:i+1,yards:400}))},{id:'r',name:'Red',rating:69,slope:120,holes:Array.from({length:18},(_,i)=>({n:i+1,par:4,si:'',yards:300}))}]});
test('copying pars or SIs changes only the requested column on the requested tee',()=>{
 const course=fixture(),copied=copyTeeColumn(course,0,1,'si');
 assert.deepEqual(copied.tees[1].holes.map(h=>h.si),Array.from({length:18},(_,i)=>i+1));
 assert.equal(course.tees[1].holes[0].si,'');assert.deepEqual(copied.tees[0],course.tees[0]);
 assert.equal(copied.tees[1].rating,69);assert.equal(copied.tees[1].slope,120);assert.equal(copied.tees[1].holes[0].yards,300);assert.equal(copied.tees[1].holes[0].par,4);assert(copied.ocrReviewRequired);assert.equal(copied.entryStatus,'draft');
 const pars=copyTeeColumn(course,0,1,'par');assert.deepEqual(pars.tees[1].holes.map(h=>h.par),course.tees[0].holes.map(h=>h.par));assert.equal(pars.tees[1].holes[0].si,'');
});
test('copy refuses incomplete, duplicate or missing-hole SI columns',()=>{
 const c=fixture();c.tees[0].holes[1].si=1;assert(!canCopyTeeColumn(c,0,'si'));assert.throws(()=>copyTeeColumn(c,0,1,'si'),/valid column/);
 c.tees[0].holes[1].si=2;c.tees[0].holes=c.tees[0].holes.filter(h=>h.n!==7);assert(!canCopyTeeColumn(c,0,'si'));
 assert.throws(()=>copyTeeColumn(fixture(),0,0,'par'),/different tee/);assert(!canCopyTeeColumn(fixture(),0,'yards'));
});
test('native-nine copy uses hole numbers and preserves hidden back-nine values',()=>{
 const c=fixture(9);c.tees[0].holes.reverse();const copied=copyTeeColumn(c,0,1,'si');
 assert.deepEqual(copied.tees[1].holes.slice(0,9).map(h=>h.si),[1,2,3,4,5,6,7,8,9]);assert.equal(copied.tees[1].holes[9].si,'');
});

test('unconfirmed default pars cannot overwrite a scanned column',()=>{const c=fixture();c.tees[0].parsConfirmed=false;assert.equal(canCopyTeeColumn(c,0,'par'),false);assert.throws(()=>copyTeeColumn(c,0,1,'par'));});

test('units and explicit distance completion survive validation and course snapshots',async()=>{
 const {courseEntryErrors}=await import('../src/courseEntry.js');const {buildCourseSnapshot,competitionCourse}=await import('../src/competitionCourse.js');
 const course={...fixture(),id:'metric',name:'Aspendos',distanceUnit:'metres',entryStatus:'complete',ocrReviewRequired:false,distancesRequired:true};course.tees=course.tees.slice(0,1);
 assert.deepEqual(courseEntryErrors(course),[]);const snap=buildCourseSnapshot(course,'White');assert.equal(snap.distanceUnit,'metres');assert.equal(snap.tee.holes[0].yards,400);assert.equal(competitionCourse({courseSnapshot:snap,tee:'White'},{courses:[]}).course.distanceUnit,'metres');
 course.tees[0].holes[4].yards='';assert(courseEntryErrors(course).some(e=>e.includes('Hole 5: distance (metres)')));course.distancesRequired=false;assert.deepEqual(courseEntryErrors(course),[]);
});

test('adding a fresh tee to a completed course never makes its default pars a copy source',()=>{const c=fixture();c.entryStatus='complete';c.tees[1].parsConfirmed=false;assert.equal(canCopyTeeColumn(c,1,'par'),false);delete c.tees[1].parsConfirmed;assert.equal(canCopyTeeColumn(c,1,'par'),true);});
