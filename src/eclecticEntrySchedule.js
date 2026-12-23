import {keepsRoundIds} from './scheduleMerge.js';
import {validateRoundSchedule} from './roundSchedule.js';
const london = new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/London',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
export function ukTime(value){
 const ms=Date.parse(value);
 return Number.isFinite(ms)?london.format(ms).replace(' ','T'):'';
}
export function savedUkTime(value){
 if(!value)return '';
 const utc=Date.parse(value+':00Z');
 const matches=[utc,utc-3600000].filter(ms=>Number.isFinite(ms)&&ukTime(new Date(ms).toISOString())===value);
 if(matches.length!==1)throw Error('Choose an unambiguous UK time outside the clock change.');
 return new Date(matches[0]).toISOString();
}
export function entryDay(i,start){
 const date=new Date(Date.parse(start.slice(0,10)+'T00:00Z')+i*86400000);
 const day=date.toISOString().slice(0,10);
 return {id:'day-'+(i+1),name:'Day '+(i+1)+' — '+date.toLocaleDateString('en-GB',{timeZone:'UTC',month:'long',day:'numeric'}),
  starts:savedUkTime(day+'T06:00'),ends:savedUkTime(day+'T18:00')};
}
export function checkEntryDays(rows,previous=[],now=Date.now()){
 for(const [i,d] of rows.entries()){
  const date=ukTime(d.starts).slice(0,10);
  if(!date||date!==ukTime(d.ends).slice(0,10)||i&&date===ukTime(rows[i-1].starts).slice(0,10))
    throw Error('Use a separate UK date for each round, opening and closing on the same day.');
 }
 if(previous.some((d,i)=>Date.parse(d.starts)<=now &&
   (d.id!==rows[i]?.id||d.starts!==rows[i].starts||d.ends!==rows[i].ends)))
   throw Error('An opened paid round cannot be rescheduled.');
}

// A live scheduled event can grow, but cannot lose/reorder its existing rounds
// or reopen a completed competition. New rounds must be in the future.
export function isEclecticScheduleExtension(previous,next) {
 return previous?.format==='eclectic'&&next?.format==='eclectic'&&previous.roundSchedule?.length>0&&
  next.roundSchedule?.length>previous.roundSchedule.length&&keepsRoundIds(previous.roundSchedule,next.roundSchedule);
}
export function checkEclecticExtension(previous,next,now=Date.now()){
 if(!isEclecticScheduleExtension(previous,next))return false;
 if(!['scheduled','live','draft'].includes(previous.status)||Date.parse(previous.ends)<=now)
  throw Error('Extend the Eclectic before its existing closing time.');
 validateRoundSchedule(next.roundSchedule,{nonOverlapping:true});
 if(next.roundSchedule.length>20||next.roundSchedule.length!==Number(next.eclecticRounds))
  throw Error('Choose 2–20 rounds and set a schedule for every day.');
 if(next.roundSchedule.slice(previous.roundSchedule.length).some(d=>Date.parse(d.starts)<=now))
  throw Error('New Eclectic days must open in the future.');
 return true;
}

export function eclecticRoundCountChangesScoring(previous,next,now=Date.now()){
 return Number(previous.eclecticRounds)!==Number(next.eclecticRounds)&&!checkEclecticExtension(previous,next,now);
}
