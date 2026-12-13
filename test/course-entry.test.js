import {test} from 'node:test';
import assert from 'node:assert/strict';
import {teeEntryErrors,courseEntryErrors,availableStrokeIndexes,courseSelectable} from '../src/courseEntry.js';
const tee=()=>({name:'Yellow',rating:72.1,slope:125,holes:Array.from({length:18},(_,i)=>({n:i+1,par:4,si:i+1}))});
test('SI choices exclude used values and retain this hole selection',()=>{const holes=tee().holes;assert.deepEqual(availableStrokeIndexes(holes,1),[2]);holes[0].si='';assert.deepEqual(availableStrokeIndexes(holes,1),[1,2]);});
test('missing and duplicate SI identify affected holes',()=>{const t=tee();t.holes[2].si='';t.holes[3].si=2;const errors=teeEntryErrors(t);assert(errors.includes('Hole 3: Stroke Index'));assert(errors.includes('Hole 2: duplicate SI 2'));assert(errors.includes('Hole 4: duplicate SI 2'));});
test('independent tees and draft selection',()=>{assert.deepEqual(courseEntryErrors({name:'Slaley Hall - Cathedral',tees:[tee(),{...tee(),name:'White'}]}),[]);assert(!courseSelectable({entryStatus:'draft'}));assert(courseSelectable({name:'Historic course'}));assert(courseEntryErrors({name:'',tees:[]}).length===2);});
