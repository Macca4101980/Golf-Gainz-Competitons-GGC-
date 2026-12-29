import React from 'react';
import {competitionHoleNumbers,configuredHiddenHoles} from './resultVisibility.js';
export default function HiddenHolePicker({competition,value,onChange}){
 const active=competitionHoleNumbers(competition);
 const selected=(value??configuredHiddenHoles(competition)).filter(n=>active.includes(n));
 const setCount=count=>onChange(active.slice(-count));
 const toggle=n=>{
  if(selected.includes(n))onChange(selected.filter(h=>h!==n));
  else if(selected.length<active.length-1)onChange([...selected,n].sort((a,b)=>a-b));
 };
 return <div className="card" style={{marginTop:8}}>
  <label>Number of hidden holes<select aria-label="Number of hidden holes" value={selected.length} onChange={e=>setCount(Number(e.target.value))}>
    {!selected.length&&<option value={0}>Choose quantity</option>}
    {active.slice(1).map((_,i)=><option key={i+1} value={i+1}>{i+1}</option>)}
  </select></label>
  <p className="muted">Choose quantity to hide the last holes, or tap the exact holes below. All other holes stay visible.</p>
  <div role="group" aria-label="Holes to hide" style={{display:'grid',gridTemplateColumns:'repeat(6,minmax(0,1fr))',gap:6}}>
   {active.map(n=><button key={n} type="button" aria-label={'Hide hole '+n} aria-pressed={selected.includes(n)} className={selected.includes(n)?'primary':'secondary'} disabled={!selected.includes(n)&&selected.length>=active.length-1} onClick={()=>toggle(n)}>{n}</button>)}
  </div>
  <small>{selected.length?'Hidden: '+selected.join(', '):'Choose at least one hole to hide.'}</small>
 </div>
}
