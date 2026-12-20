import React from 'react';
import {windowStatus} from './roundSchedule.js';
const date=value=>new Date(value).toLocaleString('en-GB',{timeZone:'Europe/London',weekday:'short',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});
export default function EclecticDaySchedule({c}){
 if(c.format!=='eclectic'||!c.roundSchedule?.length)return null;
 return <details className="eclecticDaySchedule" open><summary>{c.roundSchedule.length} DAILY ROUNDS · UK TIME</summary>
  {c.roundSchedule.map((day,i)=>{const status=['draft','cancelled'].includes(c.status)?c.status:c.status==='completed'?'closed':windowStatus(day);return <div className="eclecticDayRow" key={day.id}>
   <div className="eclecticDayHeading"><b>{day.name||`Day ${i+1}`}</b><span className={`pill ${status}`}>{status.toUpperCase()}</span></div>
   <small><span>Opens</span> {date(day.starts)}</small><small><span>Closes</span> {date(day.ends)}</small>
  </div>})}
 </details>;
}
