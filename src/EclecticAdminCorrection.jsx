import React,{useState} from 'react';

export function submittedDayOptions(cards,competition,players,playerIds) {
 return cards.filter(card=>card.compId===competition.id&&playerIds.includes(card.playerId))
  .flatMap(card=>(card.eclecticRounds||[]).filter(round=>round.scheduleId&&Array.isArray(round.gross)&&round.gross.length===18)
   .map(round=>({key:card.id+'|'+round.scheduleId,card,round,
     label:(players.find(p=>p.id===card.playerId)?.name||'Golfer')+' · '+(competition.roundSchedule.find(day=>day.id===round.scheduleId)?.name||round.name||'Round '+round.round)})));
}
export default function EclecticAdminCorrection({cards,competition,players,playerIds,client,onBeforeSave,onSaved,onClose}) {
 const options=submittedDayOptions(cards,competition,players,playerIds);
 const [selected,setSelected]=useState(options[0]?.key||'');
 const [hole,setHole]=useState(1);
 const [value,setValue]=useState('');
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState('');
 const option=options.find(o=>o.key===selected);
 const prior=option?.round.gross[hole-1];
 const valid=value.trim()!==''&&/^\d{1,2}$/.test(value)&&Number(value)!==Number(prior);
 const label=score=>Number(score)===0?'N/R':String(score);
 async function save(){
  if(!option||!valid||busy||!client)return;
  if(!confirm('Correct '+option.label+', hole '+hole+', from '+label(prior)+' to '+label(value)+'? Entry fee and all other scores stay unchanged.'))return;
  setBusy(true);setMessage('');
  try{
   await onBeforeSave?.();
   const {data,error}=await client.rpc('ggc_amend_eclectic_score',{p_card_id:option.card.id,p_schedule_id:option.round.scheduleId,p_hole:hole,p_expected_score:Number(prior),p_score:Number(value)});
   if(error)throw error;
   const corrected=data?.eclecticRounds?.find(r=>r.scheduleId===option.round.scheduleId)?.gross?.[hole-1];
   if(corrected!==Number(value))throw Error('Correction not confirmed; reload and check the saved card.');
   alert('Score corrected and saved. Reloading the card.');
   onSaved();
  }catch(error){
   setMessage(error?.message?.includes('GGC_VERSION_CONFLICT')?'This score changed elsewhere. Reload and try again.':error?.message?.includes('GGC_ENTRY_CORRECTION_CLOSED')?'The competition is closed; corrections are not available.':error?.message||'The score was not confirmed.');
   setBusy(false);
  }
 }
 return <section className="card" aria-label="Edit submitted scorecard">
  <h3>EDIT SUBMITTED SCORE</h3>
  <p className="muted">Correct the recorded gross score for a hole. No new round or entry charge is created. Changes are recorded.</p>
  {options.length?<><label>Golfer and day<select value={selected} disabled={busy} onChange={e=>{setSelected(e.target.value);setHole(1);setValue('');setMessage('')}}>{options.map(o=><option key={o.key} value={o.key}>{o.label}</option>)}</select></label>
   <label>Hole<select value={hole} disabled={busy} onChange={e=>{setHole(Number(e.target.value));setValue('');setMessage('')}}>{Array.from({length:18},(_,i)=><option key={i} value={i+1}>Hole {i+1} · {label(option?.round.gross[i])}</option>)}</select></label>
   <label>Correct gross score (0 = N/R)<input type="number" min="0" max="99" step="1" inputMode="numeric" value={value} placeholder={label(prior)} disabled={busy} onChange={e=>setValue(e.target.value)}/></label>
   <button className="primary" disabled={!valid||busy||!client} onClick={save}>{busy?'SAVING…':'SAVE CORRECTION'}</button></>:<p>No submitted days for these golfers.</p>}
  {message&&<p role="alert" className="autherror">{message}</p>}
  <button className="secondary" disabled={busy} onClick={onClose}>BACK TO SCORECARD LIST</button>
 </section>
}
