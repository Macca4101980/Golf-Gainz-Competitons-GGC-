import {ukTime,savedUkTime} from './eclecticEntrySchedule.js';
import React from 'react';
import {localDateTime,windowStatus,renamedScheduleDay} from './roundSchedule.js';
export default function RoundScheduleFields({rows,onChange,disabled=false,uk=false,focusRoundId=null}) {
 const display=uk?ukTime:localDateTime;
 const change=(index,key,value)=>{
  try{
   const saved=uk&&key!=='name'?savedUkTime(value):value;
   onChange(rows.map((row,i)=>i===index?{...row,[key]:saved,...(key==='starts'?{name:renamedScheduleDay(row,index,saved,uk)}:{})}:row));
  }catch(e){alert(e.message)}
 };
 return <div className="roundScheduleFields">{uk&&<small>All times are UK time.</small>}{rows.map((row,index)=><fieldset key={row.id} disabled={disabled}><legend>{row.name||`Round ${index+1}`} · {windowStatus(row).toUpperCase()}</legend><label>Round / day name<input autoFocus={row.id===focusRoundId} value={row.name||''} onChange={e=>change(index,'name',e.target.value)}/></label><label>Scoring opens<input type="datetime-local" value={display(row.starts)} onChange={e=>change(index,'starts',e.target.value)}/></label><label>Scoring closes<input type="datetime-local" value={display(row.ends)} onChange={e=>change(index,'ends',e.target.value)}/></label></fieldset>)}</div>;
}
