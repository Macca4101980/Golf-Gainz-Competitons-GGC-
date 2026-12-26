import React from 'react';
import {eclecticPots} from './eclecticMoneySettings.js';
import {pounds} from './eclecticMoney.js';
export default function EclecticMoneySettings({fee,onFee,settings,onChange,locked,runningCosts=0,onRunningCosts}){
 const changePot=(key,patch)=>onChange({...settings,pots:{...settings.pots,[key]:{...settings.pots[key],...patch}}});
 const allocated=eclecticPots.reduce((n,[key])=>n+Number(settings.pots[key].pence||0),0);
 return <section className="card eclecticMoneySettings"><h3>DAILY FEES &amp; FINAL PRIZES</h3>
  <p>Each golfer pays once per day started. Skipped days are free; unfinished starts still count. Prizes use the final Eclectic scores across all days.</p>
  {locked&&<p>Money settings are locked because a golfer has started.</p>}
  <fieldset disabled={locked}><legend>Entry &amp; prize rules</legend>
   <label>Daily entry fee (£)<input type="number" min="0.01" max="1000" step="0.01" value={fee} onChange={e=>onFee(e.target.value)}/></label>
   <label>Running costs per start (£)<input type="number" min="0" max={fee} step="0.01" value={runningCosts} onChange={e=>onRunningCosts(e.target.value)}/><small>Included in the full daily entry fee; excluded from prizes.</small></label>
   <label className="check"><input type="checkbox" checked={settings.allowMultiple} onChange={e=>onChange({...settings,allowMultiple:e.target.checked})}/>A golfer can win prizes in more than one category</label>
   {!settings.allowMultiple&&<small>Categories pay in order of largest pot first; Front 9, Back 9, then Overall breaks equal-pot ties. Prize winners are excluded from later categories.</small>}
   <label>Tied scores<select value={settings.ties} onChange={e=>onChange({...settings,ties:e.target.value})}><option value="share">Share the tied places’ prizes equally</option><option value="countback">Countback, then share if still tied</option></select></label>
   {settings.ties==='countback'&&<small>Last 9, 6, 3, then 1 hole of the category; lowest wins. A nine-hole category starts with the last 6.</small>}
  </fieldset>
  {eclecticPots.map(([key,label])=>{const pot=settings.pots[key];return <fieldset key={key} disabled={locked}><legend>{label}</legend>
   <label>{label} per start (£)<input type="number" min="0" max="1000" step="0.01" value={pot.pence===''?'':pot.pence/100} onChange={e=>changePot(key,{pence:e.target.value===''?'':Math.round(Number(e.target.value)*100)})}/><small>Set £0 to turn this prize off.</small></label>
   {Number(pot.pence)>0&&<div className="grid">{['1st','2nd','3rd'].map((place,i)=><label key={place}>{label} {place} (%)<input type="number" min="0" max="100" step="1" value={pot.places[i]} onChange={e=>changePot(key,{places:pot.places.map((v,n)=>n===i?(e.target.value===''?'':Number(e.target.value)):v)})}/></label>)}</div>}
  </fieldset>})}
  <p role="status">Allocated per start: {pounds(allocated)} of {pounds(Math.max(0,Math.round((Number(fee||0)-Number(runningCosts||0))*100)))}</p>
  <small>Use 100 / 0 / 0 for winner takes all. If fewer golfers qualify than paid places, their places share the full pot in the selected proportions. Tied places pool their prizes, with odd pennies assigned consistently.</small>
 </section>;
}
