import React,{useState} from 'react';
import RoundScheduleFields from './RoundScheduleFields.jsx';
import {eventScheduleRows,saveEventSchedule} from './eventSchedule.js';
import {windowStatus} from './roundSchedule.js';
import {cancelEclecticDay} from './eclecticMoney.js';
export default function EventRoundSchedule({record,state,setState,me}) {
 const [draft,setDraft]=useState(null),[expected,setExpected]=useState(null),[error,setError]=useState('');
 const group=state.societies.find(s=>s.id===record.societyId),admin=me&&(group?.ownerId===me.id||group?.admins?.includes(me.id));
 const rows=eventScheduleRows(record,state);
 if(!rows.length)return null;
 const date=v=>v?new Date(v).toLocaleString('en-GB',{...(record.dailyEntryPence?{timeZone:'Europe/London'}:{}),day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}):'Not scheduled';
 return <details className="card eventRoundSchedule ggcCompetitionDisplay"><summary>DAILY / ROUND SCHEDULE</summary>{draft?<>
 <RoundScheduleFields uk={!!record.dailyEntryPence} rows={draft} onChange={setDraft}/>{error&&<p role="alert">{error}</p>}
 <button className="primary" onClick={()=>{
  try{saveEventSchedule(state,record.id,draft,me.id,{expected});setState(previous=>{try{return saveEventSchedule(previous,record.id,draft,me.id,{expected})}catch(e){queueMicrotask(()=>setError(e.message));return previous}});setDraft(null);setError('');}catch(e){setError(e.message)}
 }}>SAVE ROUND TIMES</button><button className="secondary" onClick={()=>{setDraft(null);setError('')}}>CANCEL</button>
 </>:<>{rows.map(row=><div className="eventScheduleRow" key={row.id}><span className="eventScheduleCopy"><b>{row.name}</b><small>{date(row.starts)} → {date(row.ends)}</small></span><span className="eventScheduleStatus">{windowStatus(row).toUpperCase()}</span>{admin&&setState&&record.format==='eclectic'&&record.dailyEntryPence>0&&!row.cancelled&&!['cancelled','deleted','completed'].includes(record.status)&&<button className="secondary" onClick={()=>{if(!confirm('Cancel '+row.name+'? Any fees for this day will be removed and paid fees will become refund owed. Scores remain in the historical card but no longer contribute to the result.'))return;try{const input={compId:record.id,dayId:row.id,adminId:me.id,id:crypto.randomUUID(),at:new Date().toISOString()};cancelEclecticDay(state,input);setState(prev=>{try{return cancelEclecticDay(prev,input)}catch(e){queueMicrotask(()=>alert(e.message));return prev}})}catch(e){alert(e.message)}}}>Cancel day</button>}</div>)}{admin&&setState&&<button className="secondary" onClick={()=>{setExpected(rows);setDraft(structuredClone(rows));setError('')}}>EDIT DAYS & ROUND TIMES</button>}</>}</details>;
}
