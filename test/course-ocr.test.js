import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseOcrValues,applyCourseOcr,cleanOcrPixels,hasFrontNineSubtotalRow} from '../src/courseOcr.js';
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

test('full-column par subtotal is excluded without shifting unreadable hole positions',async()=>{
 const {cleanOcrReading}=await import('../src/courseOcr.js');
 const known='4 5 4 3 4 4 4 3 5 36 4 3 4 4 4 3 5 3 5';
 assert.equal(cleanOcrReading(known,'par',18).text.split('\n').length,18);
 const unreadable=cleanOcrReading(known.replace('4 5 4','4 ? 4'),'par',18);
 assert.equal(unreadable.text.split('\n')[1],'?');assert.equal(unreadable.text.split('\n')[9],'4');
 assert(cleanOcrReading(known,'par',9).note.includes('both nines'));
 assert.equal(cleanOcrReading(known.replace('36','33'),'par',18).text.split('\n').length,19);
});
test('drag corners cannot cross, exceed the image, or move the opposite corner',async()=>{
 const {moveOcrCorner}=await import('../src/courseOcr.js');
 const box={left:20,top:10,right:80,bottom:90};
 assert.deepEqual(moveOcrCorner(box,'start',99,-5),{left:79,top:0,right:80,bottom:90});
 assert.deepEqual(moveOcrCorner(box,'end',-5,120),{left:20,top:10,right:21,bottom:100});
});
test('row detection separates printed digits after grid cleanup',async()=>{
 const {findOcrRowBands}=await import('../src/courseOcr.js');
 const width=100,height=180,bytes=new Uint8ClampedArray(width*height*4).fill(255);
 for(const top of [20,70,120])for(let y=top;y<top+20;y++)for(let x=40;x<60;x++)bytes[(y*width+x)*4]=0;
 assert.equal(findOcrRowBands(bytes,width,height).length,3);
});
test('subtotal row layout requires exactly nineteen rows and a distinct half-card gap',async()=>{
 const {hasFrontNineSubtotalRow}=await import('../src/courseOcr.js');
 const bands=Array.from({length:19},(_,i)=>({top:i*40+(i>=10?35:0),bottom:i*40+15+(i>=10?35:0)}));
 assert(hasFrontNineSubtotalRow(bands,'par',18));assert(!hasFrontNineSubtotalRow(bands,'si',18));assert(!hasFrontNineSubtotalRow(bands,'par',9));assert(!hasFrontNineSubtotalRow(bands.slice(0,18),'par',18));
 assert(!hasFrontNineSubtotalRow(Array.from({length:19},(_,i)=>({top:i*40,bottom:i*40+15})),'par',18));
});
test('vertical line cleanup preserves separated repeated digit stems',()=>{
 const width=40,height=200,pixels=new Uint8ClampedArray(width*height*4).fill(255);
 for(let y=0;y<height;y++)for(let x=1;x<3;x++)pixels[(y*width+x)*4]=pixels[(y*width+x)*4+1]=pixels[(y*width+x)*4+2]=0;
 for(let row=0;row<10;row++)for(let y=row*20;y<row*20+14;y++)for(let x=18;x<22;x++)pixels[(y*width+x)*4]=pixels[(y*width+x)*4+1]=pixels[(y*width+x)*4+2]=0;
 const clean=cleanOcrPixels(pixels,width,height);assert.equal(clean[(5*width+1)*4],255);assert.equal(clean[(5*width+19)*4],0);
});
test('low-confidence and disagreeing OCR values stay unresolved',async()=>{
 const {chooseOcrCell}=await import('../src/courseOcr.js');
 assert.equal(chooseOcrCell({text:'4',confidence:96},{text:'5',confidence:0},'par',18),'4');
 assert.equal(chooseOcrCell({text:'5',confidence:30},{text:'5',confidence:25},'par',18),'?');
 assert.equal(chooseOcrCell({text:'4',confidence:90},{text:'5',confidence:80},'par',18),'?');
});

test('scanning a second nine rejects SIs already assigned to the first nine',()=>{
 const course=draft();
 assert.throws(()=>applyCourseOcr(course,{teeIndex:0,field:'si',startHole:10,expected:9,text:'1 2 3 4 5 6 7 8 9'}),/Duplicate Stroke Index.*1.*10/);
 const result=applyCourseOcr(course,{teeIndex:0,field:'si',startHole:10,expected:9,text:'18 17 16 15 14 13 12 11 10'});
 assert.deepEqual(result.tees[0].holes.slice(9).map(h=>h.si),[18,17,16,15,14,13,12,11,10]);
 assert.deepEqual(course.tees[0].holes.slice(9).map(h=>h.si),[10,11,12,13,14,15,16,17,18]);
});

test('separate glyph readings preserve repeated leading ones and reject weak digits',async()=>{
 const {chooseOcrDigits,ocrGlyphRects}=await import('../src/courseOcr.js');
 assert.equal(chooseOcrDigits([{text:'1',confidence:74},{text:'1',confidence:66},{text:'0',confidence:87}],'slope',18),'110');
 assert.equal(chooseOcrDigits([{text:'1',confidence:99},{text:'0',confidence:90}],'slope',18),'?');
 assert.equal(chooseOcrDigits([{text:'4',confidence:70}],'par',18),'4');
 assert.equal(chooseOcrDigits([{text:'4',confidence:45}],'par',18),'?');
 const width=80,height=50,bytes=new Uint8ClampedArray(width*height*4).fill(255);
 for(const left of [15,30,45])for(let y=10;y<35;y++)for(let x=left;x<left+8;x++)bytes[(y*width+x)*4]=0;
 assert.equal(ocrGlyphRects(bytes,width,height).length,3);
});

test('SI glyph reconciliation recovers a printed leading digit without guessing missing indexes',async()=>{
 const {reconcileOcrGlyphs,recoverNarrowOne}=await import('../src/courseOcr.js');
 assert.equal(reconcileOcrGlyphs('4','14','si',2),'14');assert.equal(reconcileOcrGlyphs('4','?','si',2),'4');assert.equal(reconcileOcrGlyphs('?','?','si',2),'?');assert.equal(reconcileOcrGlyphs('13','15','si',2),'?');
 assert.equal(recoverNarrowOne({left:0,right:12,top:0,bottom:37,ink:366},{text:'',confidence:0}).text,'1');
 assert.equal(recoverNarrowOne({left:0,right:25,top:0,bottom:37,ink:366},{text:'',confidence:0}).text,'');
 assert.equal(recoverNarrowOne({left:0,right:12,top:0,bottom:37,ink:366},{text:'7',confidence:90}).text,'7');
});

test('eight recognition uses two enclosed image counters and rejects zero',async()=>{
 const {isClosedEight}=await import('../src/courseOcr.js');const width=20,height=40,bytes=new Uint8ClampedArray(width*height*4).fill(255);
 const ink=(x,y)=>{bytes[(y*width+x)*4]=0};
 for(let y=2;y<38;y++)for(let x=2;x<18;x++)if(x<5||x>14||y<5||y>34||y>=18&&y<=21)ink(x,y);
 const glyph={left:2,right:17,top:2,bottom:37};assert(isClosedEight(bytes,width,glyph));
 for(let y=18;y<=21;y++)for(let x=5;x<=14;x++)bytes[(y*width+x)*4]=255;
 assert(!isClosedEight(bytes,width,glyph));
});

test('full distance column excludes only the identifiable front-nine subtotal row',()=>{
 const bands=Array.from({length:19},(_,i)=>({top:i*30+(i>9?20:0),bottom:i*30+15+(i>9?20:0)}));assert.equal(hasFrontNineSubtotalRow(bands,'yards',18),true);assert.equal(hasFrontNineSubtotalRow(bands,'yards',9),false);assert.equal(hasFrontNineSubtotalRow(bands.slice(0,18),'yards',18),false);
});
