import {validateRoundSchedule} from './roundSchedule.js';
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
// Only merge an unchanged round structure. Competing edits to the same field
// and invalid combinations remain conflicts for explicit organiser review.
export function mergeRoundSchedules(base,mine,theirs,{eclectic=false}={}) {
 const sameIds=(a,b)=>Array.isArray(a)&&Array.isArray(b)&&equal(a.map(r=>r.id),b.map(r=>r.id));
 if(!sameIds(base,mine)||!sameIds(base,theirs))return {conflicts:['roundSchedule structure']};
 const conflicts=[];
 const merged=theirs.map((remote,i)=>{
  const row={...remote};
  for(const key of new Set([...Object.keys(base[i]),...Object.keys(mine[i])])){
   if(equal(base[i][key],mine[i][key]))continue;
   if(!equal(base[i][key],remote[key])&&!equal(mine[i][key],remote[key]))conflicts.push(`roundSchedule/${row.id}/${key}`);
   else row[key]=mine[i][key];
  }
  return row;
 });
 if(!conflicts.length)try{validateRoundSchedule(merged,{nonOverlapping:eclectic})}catch{conflicts.push('roundSchedule invalid combined windows')}
 return {merged,conflicts};
}
