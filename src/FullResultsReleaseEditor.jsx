import React,{useState} from 'react';
import {ukTime} from './eclecticEntrySchedule.js';

export default function FullResultsReleaseEditor({comp,onSave}){
 const [expected,setExpected]=useState(()=>ukTime(comp.resultsEmbargo?.releaseAt));
 const [value,setValue]=useState(expected),[busy,setBusy]=useState(false),[error,setError]=useState('');
 async function save(){
  setBusy(true);setError('');
  try{await onSave(value,expected);setExpected(value)}catch(e){setError(e.message||'Could not save release time. Please retry.')}finally{setBusy(false)}
 }
 return <>
  <label>Full scores release (UK time)<input type="datetime-local" aria-label="Full scores release date and time" value={value} onChange={e=>setValue(e.target.value)} disabled={busy}/><small>When provisional results become full results. Scoring times stay unchanged.</small></label>
  {error&&<p role="alert">{error}</p>}
  {(value!==expected||busy||error)&&<button type="button" className="primary" disabled={busy||!value||value===expected} onClick={save}>{busy?'SAVING…':'SAVE RELEASE TIME'}</button>}
 </>
}
