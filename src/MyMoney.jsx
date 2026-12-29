import React,{useMemo} from 'react';
import {Wallet} from 'lucide-react';
import {myMoneyStatement} from './myMoneyStatement.js';
const money=pence=>new Intl.NumberFormat('en-GB',{style:'currency',currency:'GBP'}).format(pence/100);
const signed=pence=>pence>0?'+'+money(pence):money(pence);
const date=at=>at?new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'Europe/London'}).format(new Date(at)):'Date not recorded';
export default function MyMoney({state,playerId}){
 const m=useMemo(()=>myMoneyStatement(state,playerId),[state,playerId]);
 return <details className="myMoney"><summary><span><Wallet/><b>MY MONEY</b></span><strong>›</strong></summary>
 <div className="myMoneyBody">
  <div className="moneyStatementTotals">
   <div><small>PAID IN</small><b>{money(m.paidIn)}</b></div>
   <div><small>REFUND</small><b>{money(m.refunded)}</b></div>
   <div><small>PAID OUT</small><b>{money(m.paidOut)}</b></div>
   <div className={m.balance<0?'moneyNegative':'moneyPositive'}><small>BALANCE</small><b>{money(Math.abs(m.balance))}</b><small>{m.balance>0?'Net credit':m.balance<0?'Net to pay':'Settled'}</small></div>
  </div>
  {m.refundsOwed.length>0&&<details className="moneyStatementDetails"><summary>Refund owed <b>{money(m.refundOwedTotal)}</b></summary><p>Cancelled competition or round. Included in your balance; not yet refunded.</p>{m.refundsOwed.map(item=><div className="moneyPendingRow" key={item.id}><span>{item.name}</span><b>{money(item.amount)}</b></div>)}</details>}
  {m.pending.length>0&&<details className="moneyStatementDetails"><summary>Upcoming entry fees <b>{money(m.pendingTotal)}</b></summary><p>Deducted when you start your round. Payments already recorded are included above.</p>{m.pending.map(item=><div className="moneyPendingRow" key={item.id}><span>{item.name}</span><b>{money(item.amount)}</b></div>)}</details>}
  <details className="moneyStatementDetails"><summary>STATEMENT <span>{m.transactions.length} transactions</span></summary>
   {m.undated&&<p>Historical totals without dates appear first. Running balances reflect the displayed order, not a verified bank history.</p>}
   {!m.transactions.length&&<p>No recorded transactions yet.</p>}
   {m.transactions.map(t=><div className="moneyStatementRow" key={t.id}><div><small>{date(t.at)}</small><b>{t.account}</b><span>{t.description}</span>{t.detail&&<small>{t.detail}</small>}</div><div><b className={t.amount>0?'moneyCredit':''}>{signed(t.amount)}</b><small>Balance {money(t.balance)}</small></div></div>)}
  </details>
  {m.unconfirmed.length>0&&<details className="moneyStatementDetails"><summary>Unconfirmed historical records</summary><p>Excluded from the confirmed balance until the organiser confirms historic payouts.</p>{m.unconfirmed.map(name=><p key={name}>{name}</p>)}</details>}
  <p className="moneyStatementNote">Private recorded totals across all groups. Net credit is not a shared bank balance.</p>
 </div></details>;
}
