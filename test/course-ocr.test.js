import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseOcrValues,applyCourseOcr,cleanOcrPixels} from '../src/courseOcr.js';
import {courseEntryErrors} from '../src/courseEntry.js';
const draft=()=>({id:'c',name:'Course',holeCount:18,tees:[{id:'t',name:'Yellow',rating:71,slope:125,holes:Array.from({length:18},(_,i)=>({n:i+1,par:4,si:i+1}))}]});
test('OCR preserves hole alignment by refusing missing, extra and unreadable entries',()=>{
 assert.throws(()=>applyCourseOcr(draft(),{teeIndex:0,field:'par',expected:9,text:'4 4 3 5 3 4 4 4'}),/exactly 9/);
 assert.throws(()=>applyCourseOcr(draft(),{teeIndex:0,field:'par',expected:9,text:'4 4 ? 5 3 4 4 4 4'}),/valid/);
 assert.deepEqual(parseOcrValues('11\n3\n7\n13\n17\n5\n9\n1\n15','si',18).invalid,[]);
 assert.equal(parseOcrValues('1 2 2','si',18).invalid.length,1);
});
test('reading a real printed Sharpley par column fills only the chosen nine holes, pending review',()=>{
 const before=draft(),result=applyCourseOcr(before,{teeIndex:0,field:'par',startHole:1,expected:9,text:'4\n4\n3\n5\n3\n4\n4\n4\n4'});
 assert.deepEqual(result.tees[0].holes.slice(0,9).map(h=>h.par),[4,4,3,5,3,4,4,4,4]);
 assert.deepEqual(result.tees[0].holes.slice(9),before.tees[0].holes.slice(9));
 assert(result.ocrReviewRequired);assert.equal(result.entryStatus,'draft');
 assert(courseEntryErrors(result).includes('Review scanned values against the original scorecard'));
 assert.deepEqual(courseEntryErrors({...result,ocrReviewRequired:false}),[]);
});
test('rating and slope scan cannot replace the wrong tee or affect hole scores',()=>{
 const before=draft();before.tees.push({...before.tees[0],id:'red',name:'Red'});
 const result=applyCourseOcr(before,{teeIndex:1,field:'rating',expected:1,text:'69.7'});
 assert.equal(result.tees[1].rating,69.7);assert.deepEqual(result.tees[0],before.tees[0]);
 assert.deepEqual(result.tees[1].holes,before.tees[1].holes);
 assert.throws(()=>applyCourseOcr(before,{teeIndex:1,field:'slope',expected:1,text:'15'}),/valid/);
});
test('native nine-hole scans reject SI 10 and a nonexistent back nine',()=>{
 const nine={...draft(),holeCount:9};nine.tees[0].holes=nine.tees[0].holes.slice(0,9);
 assert.throws(()=>applyCourseOcr(nine,{teeIndex:0,field:'si',expected:9,text:'1 2 3 4 5 6 7 8 10'}),/valid/);
 assert.throws(()=>applyCourseOcr(nine,{teeIndex:0,field:'par',startHole:10,expected:9,text:'4 4 4 4 4 4 4 4 4'}),/outside/);
});
test('preprocessing handles white digits on coloured dark backgrounds without mutating the original',()=>{
 const width=10,height=10,input=new Uint8ClampedArray(width*height*4);for(let i=0;i<100;i++){input[i*4+3]=255;if(i===44)input.fill(255,i*4,i*4+4)}
 const output=cleanOcrPixels(input,width,height);assert.equal(input[0],0);assert.equal(output[0],255);assert.equal(output[44*4],0);
});
