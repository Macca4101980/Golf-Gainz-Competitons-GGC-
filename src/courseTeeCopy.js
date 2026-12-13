import {courseHoleCount} from './courseEntry.js';
export function canCopyTeeColumn(course,sourceIndex,field){
 if(!['par','si'].includes(field))return false;
 if(field==='par'&&course.tees?.[sourceIndex]?.parsConfirmed!==true&&(course.tees?.[sourceIndex]?.parsConfirmed===false||course.entryStatus!=='complete'))return false;
 const count=courseHoleCount(course),holes=course.tees?.[sourceIndex]?.holes||[];
 const values=Array.from({length:count},(_,i)=>holes.find(h=>Number(h.n)===i+1)?.[field]);
 return values.every(v=>v!==''&&v!=null&&Number.isInteger(Number(v))&&(field==='par'?v>=3&&v<=6:v>=1&&v<=count))&&(field!=='si'||new Set(values.map(Number)).size===count);
}
export function copyTeeColumn(course,sourceIndex,targetIndex,field){
 if(sourceIndex===targetIndex||!course.tees?.[targetIndex]||!canCopyTeeColumn(course,sourceIndex,field))throw Error('Choose a different tee with a complete, valid column to copy.');
 const count=courseHoleCount(course),source=course.tees[sourceIndex];
 return {...course,entryStatus:'draft',tees:course.tees.map((t,i)=>i!==targetIndex?t:{...t,...(field==='par'?{parsConfirmed:true}:{}),holes:t.holes.map(h=>Number(h.n)<=count?{...h,[field]:Number(source.holes.find(s=>Number(s.n)===Number(h.n))[field])}:h)})};
}
