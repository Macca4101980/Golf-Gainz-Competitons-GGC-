import {test} from 'node:test';import assert from 'node:assert/strict';
import {searchGgcCourses} from '../src/courseCatalog.js';
const card=(id,name,count=18)=>({id,name,holeCount:count,entryStatus:'complete',tees:[{id:'t',name:'Yellow',rating:count===9?35:70,slope:120,holes:Array.from({length:count},(_,i)=>({n:i+1,par:4,si:i+1}))}]});
test('shared search matches club words regardless of case and excludes incomplete cards',()=>{
 const good=card('a','Slaley Hall - Cathedral'),nine=card('b','Sharpley Nine',9),draft={...card('d','Slaley Draft'),entryStatus:'draft'},review={...card('r','Slaley Scan'),ocrReviewRequired:true},bad=card('e','Slaley Missing');bad.tees[0].holes[3].si='';
 assert.deepEqual(searchGgcCourses([good,nine,draft,review,bad],'HALL cathedral').map(c=>c.id),['a']);
 assert.deepEqual(searchGgcCourses([good,nine,draft,review,bad]).map(c=>c.id),['b','a']);
 assert.deepEqual(searchGgcCourses([good],'nowhere'),[]);
});
