import {validateRoundSchedule} from './roundSchedule.js';
const canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
const equal=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
export const keepsRoundIds=(base,next)=>Array.isArray(base)&&Array.isArray(next)&&next.length>=base.length&&base.every((r,i)=>r.id===next[i]?.id);
// Eclectic can append dates without moving any existing round ID. Competing
// extensions, reorders, deletions and conflicting field edits require review.
export function mergeRoundSchedules(base,mine,theirs,{eclectic=false}={}) {
 const sameIds=(a,b)=>Array.isArray(a)&&Array.isArray(b)&&equal(a.map(r=>r.id),b.map(r=>r.id));
 const appendable=eclectic&&base.length>0&&keepsRoundIds(base,mine)&&keepsRoundIds(base,theirs);
 if(!appendable&&(!sameIds(base,mine)||!sameIds(base,theirs)))return {conflicts:['roundSchedule structure']};
 const localTail=mine.slice(base.length),remoteTail=theirs.slice(base.length);
 if(localTail.length&&remoteTail.length&&!equal(localTail,remoteTail))return {conflicts:['roundSchedule structure']};
 const conflicts=[];
 const merged=theirs.slice(0,base.length).map((remote,i)=>{
  const row={...remote};
  for(const key of new Set([...Object.keys(base[i]),...Object.keys(mine[i])])){
   if(equal(base[i][key],mine[i][key]))continue;
   if(!equal(base[i][key],remote[key])&&!equal(mine[i][key],remote[key]))conflicts.push(`roundSchedule/${row.id}/${key}`);
   else row[key]=mine[i][key];
  }
  return row;
 });
 merged.push(...structuredClone(remoteTail.length?remoteTail:localTail));
 if(!conflicts.length)try{validateRoundSchedule(merged,{nonOverlapping:eclectic})}catch{conflicts.push('roundSchedule invalid combined windows')}
 return {merged,conflicts};
}
