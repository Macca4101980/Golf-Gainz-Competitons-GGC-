import React,{useState} from 'react';
import {ukTime} from './eclecticEntrySchedule.js';

export default function FullResultsReleaseEditor({comp,onSave}){
 const [expected,setExpected]=useState(()=>ukTime(comp.resultsEmbargo?.releaseAt));
 const [value,setValue]=useState(expected),[busy,setBusy]=useState(false),[error,setError]=useState('');
 async function save(){
  setBusy(true);setError('');
  try{await onSave(value,expected);setExpected(value)}catch(e){setError(e.message||'Could not save release time. Please retry.')}finally{setBusy(false)}
 }
 return <div className="card">
  <h3>FULL SCORES RELEASE</h3>
  <label>Release date &amp; time (UK)<input type="datetime-local" aria-label="Full scores release date and time" value={value} onChange={e=>setValue(e.target.value)} disabled={busy}/></label>
  <small>Only changes when provisional results become full results. Scoring opens and closes at the existing times.</small>
  {error&&<p role="alert">{error}</p>}
  <button type="button" className="primary" disabled={busy||!value||value===expected} onClick={save}>{busy?'SAVING…':'SAVE RELEASE TIME'}</button>
 </div>
}
