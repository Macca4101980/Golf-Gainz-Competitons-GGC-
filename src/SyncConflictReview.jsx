import React,{useState} from 'react';
export default function SyncConflictReview({state,me,store,onAcceptCloud}) {
 const [review,setReview]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const markers=(state.syncBlockedRecords||[]).filter(m=>{
  const record=state[m.kind]?.find(r=>String(r.id)===String(m.id));
  const c=m.kind==='cards'?state.comps.find(c=>c.id===record?.compId):record;
  const group=state.societies.find(g=>g.id===c?.societyId);
  return record&&group&&(group.ownerId===me?.id||group.admins?.includes(me?.id));
 });
 if(!markers.length||!store)return null;
 return <details className="card"><summary>SAVED CHANGES NEED REVIEW · {markers.length}</summary><p>Conflicting local changes are retained. Review the saved copy before choosing which to keep.</p>{markers.map(m=><button className="secondary" key={m.kind+m.id} disabled={busy} onClick={async()=>{setBusy(true);setError('');try{const remote=await store.load(m.kind,m.id);setReview({marker:m,remote,local:state[m.kind].find(r=>String(r.id)===String(m.id))})}catch(e){setError(e.message)}finally{setBusy(false)}}}>REVIEW {state[m.kind].find(r=>String(r.id)===String(m.id))?.name||m.kind+' '+m.id}</button>)}{review&&<div><h3>{review.local.name||'Scorecard conflict'}</h3><label>Local copy<pre style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{JSON.stringify({gross:review.local.gross,roundSchedule:review.local.roundSchedule},null,2)}</pre></label><label>Saved cloud copy<pre style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{JSON.stringify({gross:review.remote?.gross,roundSchedule:review.remote?.roundSchedule},null,2)}</pre></label><button className="primary" disabled={busy||!review.remote} onClick={async()=>{setBusy(true);setError('');try{await onAcceptCloud(review);setReview(null)}catch(e){setError(e.message)}finally{setBusy(false)}}}>KEEP SAVED CLOUD COPY</button><button className="secondary" onClick={()=>setReview(null)}>CLOSE WITHOUT CHANGING</button></div>}{error&&<p role="alert">{error}</p>}</details>;
}
