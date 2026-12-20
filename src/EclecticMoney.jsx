import {eclecticMoneySettings} from './eclecticMoneySettings.js';
import React from 'react';
import {eclecticLedger,paidEclectic,pounds} from './eclecticMoney.js';

function Totals({row}) {
 return <>
  <p>{row.days.length} × {pounds(row.entryPence)} = {pounds(row.fees)} · {pounds(row.paid)} paid in</p>
  <small>{row.days.map(d=>d.name).join(' · ')}</small>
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
  return row?<section key={c.id} className="myMoneyLeague"><h3>{c.name}</h3><Totals row={row}/></section>:null;
 });
}

export function EclecticPots({c,state}) {
 const ledger=eclecticLedger(c,state);
 return <section className="card"><h3>ECLECTIC PRIZES</h3>
  <p>{ledger.starts} starts · {pounds(ledger.fund)} prize fund</p>
  {ledger.prizes.map(p=><div key={p.label}><b>{p.label} · {pounds(p.pot)}</b>
   {ledger.closed && <p>{p.awards.map(a=>a.name+' '+pounds(a.amount)).join(' · ')||'No qualifying score · unallocated'}</p>}
  </div>)}
  <small>{eclecticMoneySettings(c).allowMultiple?'A golfer can win multiple categories.':'One category per golfer, largest pot first.'} {eclecticMoneySettings(c).ties==='countback'?'Ties use countback, then share if still equal.':'Tied places share their prizes.'}</small>
 </section>;
}

export function EclecticAccounts({c,state,me,setState}) {
 const group=state.societies.find(s=>s.id===c.societyId);
 if(!me || !(group?.ownerId===me.id||group?.admins?.includes(me.id)))return null;
 const {rows}=eclecticLedger(c,state);
 function record(row,field,amount){
  if(!confirm('Record '+pounds(amount)+' '+(field==='days'?'received from ':'paid to ')+row.name+'? This records a payment only.'))return;
  setState(prev=>{
   const current=prev.comps.find(x=>x.id===c.id);
   if(!current||current.dailyReceipts!==c.dailyReceipts)return prev;
   const receipt={...c.dailyReceipts?.[row.playerId],[field]:field==='days'?row.days.map(d=>d.id):row.won};
   const dailyReceipts={...c.dailyReceipts,[row.playerId]:receipt};
   const at=new Date().toISOString();
   return {...prev,comps:prev.comps.map(x=>x.id===c.id?{...x,dailyReceipts,updatedAt:at}:x),
    audit:[...(prev.audit||[]),{id:crypto.randomUUID(),societyId:c.societyId,compId:c.id,playerId:row.playerId,editedById:me.id,
      action:field==='days'?'ECLECTIC FEES RECEIVED':'ECLECTIC PRIZES PAID',amountPence:amount,at}]};
  });
 }
 return <details className="card"><summary>ENTRY FEES &amp; WINNINGS · {pounds(rows.reduce((n,r)=>n+r.due,0))} entry due</summary>
  {rows.map(r=><section className="myMoneyLeague" key={r.playerId}><h3>{r.name}</h3><Totals row={r}/>
   {r.due>0&&<button className="secondary" onClick={()=>record(r,'days',r.due)}>Record {pounds(r.due)} received</button>}
   {r.won>r.paidOut&&<button className="secondary" onClick={()=>record(r,'paidOut',r.won-r.paidOut)}>Record {pounds(r.won-r.paidOut)} paid out</button>}
  </section>)}
 </details>;
}
