import {test} from 'node:test';
import assert from 'node:assert/strict';
import {courseChangesAcknowledged} from '../src/courseSave.js';
test('unrelated score failure does not hide an acknowledged course save',()=>{
 const course={id:'course',name:'Course',entryStatus:'draft'};
 const coordinator={getBaseline:()=>({courses:[course],cards:[{id:'card',gross:[4]}]})};
 assert(courseChangesAcknowledged(coordinator,{courses:[course],cards:[{id:'card',gross:[5]}]}));
 assert(!courseChangesAcknowledged(coordinator,{courses:[{...course,name:'Unsaved rename'}]}));
 assert(!courseChangesAcknowledged(coordinator,{courses:[],deletedCourseIds:['course']}));
 assert(!courseChangesAcknowledged({getBaseline:()=>null},{courses:[course]}));
});
