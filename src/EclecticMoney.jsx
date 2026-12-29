import {eclecticMoneySettings} from './eclecticMoneySettings.js';
import React, {useState} from 'react';
import {Trophy,Wallet} from 'lucide-react';
import CompetitionResultSection from './CompetitionResultSection.jsx';
import {eclecticLedger,paidEclectic,pounds,recordEclecticCancellationRefund} from './eclecticMoney.js';

import {competitionMoneyForGroup} from './competitionMoney.js';
import {StandaloneAccounts} from './StandaloneCompetitionMoney.jsx';

function Totals({row}) {
 return <>
  <p>{row.days.length} × {pounds(row.entryPence)} = {pounds(row.fees)} · {pounds(row.paid)} paid in</p>
  <small className="competitionMoneyDetail">{row.days.map(d=>d.name).join(' · ')}</small>
  {row.refundOwed>0&&<p>Cancelled round · Refund owed: {pounds(row.refundOwed)}</p>}
  {row.refunds.map(r=><p key={r.id}>Refund {pounds(r.amount)} · {r.reason}</p>)}
  {row.costPence>0&&<small className="competitionMoneyDetail">Includes {pounds(row.costPence)} running costs</small>}
  {row.fees>0&&row.due===0&&<div className="competitionMoneyPaid"><span aria-hidden="true">✓</span><strong>Entry fee paid · {pounds(row.paid)}</strong></div>}
  <div className="myMoneyTotals">
   <span><small>ENTRY DUE</small><b>{pounds(row.due)}</b></span>
   <span><small>WON</small><b>{pounds(row.won)}</b></span>
   <span><small>PAID OUT</small><b>{pounds(row.paidOut)}</b></span>
  </div>
  {row.prizes.map(p=><p key={p.label}>{p.label} · {pounds(p.amount)}</p>)}
  <b>{row.balance===0?(row.due?'Net balance £0.00':'Settled'):(row.balance>0?'Net to receive ':'Net to pay ')+pounds(Math.abs(row.balance))}</b>
 </>;
}

export function PersonalEclecticMoney({state,playerId}) {
 return (state.comps||[]).filter(c=>paidEclectic(c)&&!['draft','cancelled','deleted'].includes(c.status)).map(c=>{
  const row=eclecticLedger(c,state).rows.find(r=>r.playerId===playerId);
  return row?<section key={c.id} className="myMoneyLeague eclecticMoneyPlayer ggcCompetitionDisplay"><h3>{c.name}</h3><Totals row={row}/></section>:null;
 });
}

export function EclecticPots({c,state,embedded=false}) {
 const ledger=eclecticLedger(c,state);
 const content=<>
  {ledger.runningCosts>0&&<p className="muted">{pounds(ledger.runningCosts)} running costs excluded from the prize fund.</p>}
  {ledger.prizes.map(p=><div className="eclecticPrizeRow" key={p.label}><span><b>{p.label}</b>
   {ledger.closed&&<small>{p.awards.map(a=>a.name+' '+pounds(a.amount)).join(' · ')||'No qualifying score · unallocated'}</small>}
  </span><strong>{pounds(p.pot)}</strong></div>)}
  <p className="muted eclecticPrizeRules">{eclecticMoneySettings(c).allowMultiple?'A golfer can win multiple categories.':'One category per golfer, largest pot first.'} {eclecticMoneySettings(c).ties==='countback'?'Ties use countback, then share if still equal.':'Tied places share their prizes.'}</p>
 </>;
 return embedded?content:<CompetitionResultSection title="PRIZES" icon={Trophy} subtitle={`${ledger.starts} start${ledger.starts===1?'':'s'} · ${pounds(ledger.fund)} prize fund`} className="eclecticPrizes">{content}</CompetitionResultSection>;
}

export function EclecticAccounts({c,state,me,setState,embedded=false}) {
 const group=state.societies.find(s=>s.id===c.societyId);
 if(!me || !(group?.ownerId===me.id||group?.admins?.includes(me.id)))return null;
 const {rows}=eclecticLedger(c,state);
 function record(row,field,amount){
  if(!confirm('Record '+pounds(amount)+' '+(field==='days'?'received from ':'paid to ')+row.name+'? This records a payment only.'))return;
  setState(prev=>{
   const current=prev.comps.find(x=>x.id===c.id);
   if(!current||current.dailyReceipts!==c.dailyReceipts||current.roundSchedule!==c.roundSchedule||current.status!==c.status)return prev;
   const receipt={...c.dailyReceipts?.[row.playerId],[field]:field==='days'?[...new Set([...(current.dailyReceipts?.[row.playerId]?.days||[]),...row.days.map(d=>d.id)])]:row.won,[field+'At']:new Date().toISOString()};
   const dailyReceipts={...c.dailyReceipts,[row.playerId]:receipt};
   const at=new Date().toISOString();
   return {...prev,comps:prev.comps.map(x=>x.id===c.id?{...x,dailyReceipts,updatedAt:at}:x),
    audit:[...(prev.audit||[]),{id:crypto.randomUUID(),societyId:c.societyId,compId:c.id,playerId:row.playerId,editedById:me.id,
      action:field==='days'?'ECLECTIC FEES RECEIVED':'ECLECTIC PRIZES PAID',amountPence:amount,at}]};
  });
 }
 const content=<>
  {embedded&&<h4>ENTRY FEES &amp; WINNINGS · {pounds(rows.reduce((n,r)=>n+r.due,0))} entry due</h4>}
  {!rows.length&&<p className="muted">No daily starts recorded yet.</p>}
  {rows.map(r=><section className="myMoneyLeague eclecticMoneyPlayer" key={r.playerId}><h4>{r.name}</h4><Totals row={r}/>
   {r.refundableDays.map(d=><button className="secondary" key={d.id} onClick={()=>{if(confirm('Record '+pounds(d.amount)+' already refunded to '+r.name+' for '+d.name+'?'))setState(prev=>recordEclecticCancellationRefund(prev,{compId:c.id,playerId:r.playerId,dayId:d.id,adminId:me.id,amount:d.amount,id:crypto.randomUUID(),at:new Date().toISOString()}))}}>Record {pounds(d.amount)} refund · {d.name}</button>)}
   {r.due>0&&<button className="secondary" onClick={()=>record(r,'days',r.due)}>Record {pounds(r.due)} received</button>}
   {r.won>r.paidOut&&<button className="secondary" onClick={()=>record(r,'paidOut',r.won-r.paidOut)}>Record {pounds(r.won-r.paidOut)} paid out</button>}
  </section>)}
 </>;
 return embedded?content:<CompetitionResultSection title="ENTRY FEES & WINNINGS" icon={Wallet} subtitle={`${pounds(rows.reduce((n,r)=>n+r.due,0))} entry due`} className="eclecticAccounts">{content}</CompetitionResultSection>;
}

export function EclecticCompetitionMoney({state,society,me,setState}) {
 const [selectedId,setSelectedId]=useState('');
 const competitions=competitionMoneyForGroup(state,society?.id);
 const selected=competitions.find(c=>c.id===selectedId)||competitions[0];
 if(!me||!(society?.ownerId===me.id||society?.admins?.includes(me.id)))return null;
 return <div className="card settingsPanel ggcCompetitionDisplay">
  <h3>COMPETITION MONEY</h3>
  {!selected?<p className="muted">No paid standalone competitions in this group.</p>:<>
   <label>Competition<select value={selected.id} onChange={e=>setSelectedId(e.target.value)}>{competitions.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
   {paidEclectic(selected)?<>
    <EclecticPots c={selected} state={state} embedded/>
    <EclecticAccounts c={selected} state={state} me={me} setState={setState} embedded/>
   </>:<StandaloneAccounts c={selected} state={state} me={me} setState={setState}/>}
  </>}
 </div>;
}
