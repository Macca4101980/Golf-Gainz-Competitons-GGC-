import React,{useState} from 'react';
import {pounds} from './eclecticMoney.js';
import {paidStandaloneCompetition,standaloneLedger,recordCompetitionPayment} from './competitionMoney.js';
import {paidEclectic} from './eclecticMoney.js';

function Totals({row}){
 return <>
  <p>{pounds(row.fees)} entry incl. any 2s fee · {pounds(row.paid)} paid in</p>
  {row.refunded>0&&<p><b>{pounds(row.refunded)} refunded</b> · {pounds(row.netPaid)} net paid in</p>}
  {row.costPence>0&&<small className="competitionMoneyDetail">Includes {pounds(row.costPence)} running costs</small>}
  {row.fees>0&&row.due===0&&<div className="competitionMoneyPaid"><span aria-hidden="true">✓</span><strong>Entry fee paid · {pounds(row.netPaid)}</strong></div>}
  <div className="myMoneyTotals">
   <span><small>ENTRY DUE</small><b>{pounds(row.due)}</b></span>
   <span><small>WON</small><b>{pounds(row.won)}</b></span>
   <span><small>PAID OUT</small><b>{pounds(row.paidOut)}</b></span>
  </div>
  {row.refunds.map(r=><p key={r.id} className="muted">Refund {pounds(r.amount)} · {r.at?new Date(r.at).toLocaleDateString('en-GB'):''}{r.reason?' · '+r.reason:''}</p>)}
  {row.prizes.map(p=><p key={p.label}>{p.label} · {pounds(p.amount)}</p>)}
  {row.paidOut>row.won&&<p className="muted">Recorded payout exceeds current winnings — review with the organiser.</p>}
  <b>{row.balance===0?(row.due?'Net balance £0.00':'Settled'):(row.balance>0?'Net to receive ':'Net to pay ')+pounds(Math.abs(row.balance))}</b>
 </>;
}

function RefundEntry({row,onRecord}){
 const [open,setOpen]=useState(false),[amount,setAmount]=useState(''),[allocation,setAllocation]=useState('prize'),[reason,setReason]=useState('');
 const value=/^\d+(?:\.\d{1,2})?$/.test(amount)?Math.round(Number(amount)*100):0;
 if(!row.refundable)return null;
 if(!open)return <button className="secondary" onClick={()=>{setAmount((row.refundable/100).toFixed(2));setOpen(true)}}>Record refund</button>;
 return <div className="card"><label>Refund amount (£)<input type="number" min="0.01" max={row.refundable/100} step="0.01" inputMode="decimal" value={amount} onChange={e=>setAmount(e.target.value)}/></label>
  <small>Maximum {pounds(row.refundable)} previously received and not refunded.</small>
  {row.fees>0&&<label>Reduce<select value={allocation} onChange={e=>setAllocation(e.target.value)}><option value="prize">Prize contribution first</option><option value="cost">Running costs first</option><option value="cash">Cash only — charge unchanged</option></select></label>}
  <label>Reason (optional)<input maxLength={160} value={reason} onChange={e=>setReason(e.target.value)} placeholder="e.g. Withdrawn or breakfast refund"/></label>
  <small>This records money already returned. It does not send money or change the playing roster.</small>
  <button className="primary" disabled={value<=0||value>row.refundable} onClick={()=>{if(onRecord(row,value,allocation,reason)){setOpen(false);setReason('')}}}>Confirm {pounds(value)} refund</button>
  <button className="secondary" onClick={()=>setOpen(false)}>Cancel</button>
 </div>;
}

export function StandaloneAccounts({c,state,me,setState}){
 const group=(state.societies||[]).find(s=>s.id===c.societyId);
 if(!me||!(group?.ownerId===me.id||group?.admins?.includes(me.id)))return null;
 const ledger=standaloneLedger(c,state);if(!ledger)return null;
 const {rows,prizes}=ledger;
 function refund(row,amount,allocation,reason){
  if(!confirm(`Record ${pounds(amount)} already refunded to ${row.name}?`))return false;
  const payment={compId:c.id,playerId:row.playerId,adminId:me.id,field:'refund',amount,allocation,reason,expectedRefunded:row.refunded,at:new Date().toISOString(),id:crypto.randomUUID()};
  setState(prev=>recordCompetitionPayment(prev,payment));return true;
 }
 function record(row,field,amount){
  if(!confirm(`Record ${pounds(amount)} ${field==='paid'?'received from':'paid to'} ${row.name}? This records a payment only.`))return;
  const payment={compId:c.id,playerId:row.playerId,adminId:me.id,field,amount,at:new Date().toISOString(),id:crypto.randomUUID()};
  setState(prev=>recordCompetitionPayment(prev,payment));
 }
 return <>
  <p className="muted">{rows.filter(r=>r.fees>0).length} entrants · {pounds(ledger.entryPence)} per golfer{ledger.twoPence>0?` + ${pounds(ledger.twoPence)} 2s`:''}</p>
  {ledger.costPence>0&&<p>{pounds(ledger.costPence)} running costs per golfer · {pounds(ledger.prizeEntryPence)} to prizes</p>}
  {prizes.map(p=><div className="eclecticPrizeRow" key={p.label}><span><b>{p.label}</b>{ledger.closed&&<small>{p.awards.map(a=>`${a.name} ${pounds(a.amount)}`).join(' · ')||'No qualifying result · unallocated'}</small>}</span><strong>{pounds(p.pot)}</strong></div>)}
  {!ledger.closed&&<p className="muted">Winnings are allocated when the competition is complete and full results are released.</p>}
  <h4>COMPETITION RECONCILIATION</h4>
  <div className="myMoneyTotals">
   <span><small>PRIZE FUND</small><b>{pounds(ledger.fund+ledger.twosFund)}</b></span>
   <span><small>PAID IN</small><b>{pounds(ledger.paidIn)}</b></span>
   <span><small>PAID OUT</small><b>{pounds(ledger.paidOut)}</b></span>
  </div>
  {ledger.refunded>0&&<p><b>{pounds(ledger.refunded)} refunded</b> · {pounds(ledger.netPaidIn)} net received</p>}
  {ledger.runningCosts>0&&<p>{pounds(ledger.runningCosts)} total running costs reserved (not prize money)</p>}
  <p>{pounds(ledger.due)} entry fees outstanding · {pounds(ledger.netPaidIn-ledger.paidOut)} recorded balance</p>
  {ledger.closed&&<p>{pounds(ledger.unallocated)} unallocated prize fund</p>}
  <h4>ENTRY FEES &amp; WINNINGS</h4>
  {!rows.length&&<p className="muted">No competition entrants yet.</p>}
  {rows.map(r=><section className="myMoneyLeague eclecticMoneyPlayer" key={r.playerId}><h4>{r.name}</h4><Totals row={r}/>
   {r.due>0&&<button className="secondary" onClick={()=>record(r,'paid',r.due)}>Record {pounds(r.due)} received</button>}
   <RefundEntry key={`${c.id}-${r.playerId}`} row={r} onRecord={refund}/>
   {ledger.closed&&r.won>r.paidOut&&<button className="secondary" onClick={()=>record(r,'paidOut',r.won-r.paidOut)}>Record {pounds(r.won-r.paidOut)} paid out</button>}
  </section>)}
 </>;
}

export function PersonalStandaloneMoney({state,playerId}){
 return (state.comps||[]).filter(c=>paidStandaloneCompetition(c)&&!paidEclectic(c)&&(c.entries?.includes(playerId)||c.competitionReceipts?.[playerId])).map(c=>{
  const row=standaloneLedger(c,state)?.rows.find(r=>r.playerId===playerId);
  return row?<section key={c.id} className="myMoneyLeague eclecticMoneyPlayer ggcCompetitionDisplay"><h3>{c.name}</h3><Totals row={row}/></section>:null;
 });
}
