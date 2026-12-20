import React from 'react';
import {localDateTime,windowStatus} from './roundSchedule.js';
export default function RoundScheduleFields({rows,onChange,disabled=false}) {
 const change=(index,key,value)=>onChange(rows.map((row,i)=>i===index?{...row,[key]:value}:row));
 return <div className="roundScheduleFields">{rows.map((row,index)=><fieldset key={row.id} disabled={disabled}><legend>{row.name||`Round ${index+1}`} · {windowStatus(row).toUpperCase()}</legend><label>Round / day name<input value={row.name||''} onChange={e=>change(index,'name',e.target.value)}/></label><label>Scoring opens<input type="datetime-local" value={localDateTime(row.starts)} onChange={e=>change(index,'starts',e.target.value)}/></label><label>Scoring closes<input type="datetime-local" value={localDateTime(row.ends)} onChange={e=>change(index,'ends',e.target.value)}/></label></fieldset>)}</div>;
}
