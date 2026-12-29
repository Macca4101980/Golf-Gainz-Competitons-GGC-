import {paidStandaloneCompetition,standaloneLedger} from './competitionMoney.js';
import {paidEclectic,eclecticLedger} from './eclecticMoney.js';
import {playerMoneySummaries} from './leagueMoneyLedger.js';
import {isSwindle} from './swindleRules.js';
import {swindleFinance} from './swindleFinance.js';
import {cardHasPlayerActivity} from './competitionFinalisation.js';

const instant=v=>typeof v==='string'&&Number.isFinite(Date.parse(v))?v:null;
const earliest=values=>values.map(instant).filter(Boolean).sort((a,b)=>Date.parse(a)-Date.parse(b))[0]||null;
const latest=values=>values.map(instant).filter(Boolean).sort((a,b)=>Date.parse(b)-Date.parse(a))[0]||null;
const money=v=>Number.isSafeInteger(v)?v:0;
const priority={receipt:0,refund:1,fee:2,prize:3,payout:4};
const matchGroup=(g,id)=>g.playerIds?.includes(id);
function startEvidence(c,state,playerId){
 const cards=(state.cards||[]).filter(x=>x.compId===c.id&&x.playerId===playerId&&!x.mergedIntoCardId);
 const groups=(c.roundGroups||[]).filter(g=>matchGroup(g,playerId));
 const startedAt=earliest([...cards.map(x=>x.startedAt),...groups.map(x=>x.startedAt)]);
 const played=cards.some(x=>cardHasPlayerActivity(x,c)||x.submitted&&x.eclecticStarts?.length)||
  groups.some(g=>g.teamGross?.some(x=>+x>0));
 return {started:!!startedAt||played,at:startedAt};
}
// Derived display only. Nothing in this module writes scorecards, receipts or awards.
// Where legacy records have only totals, preserve those totals without inventing history.
export function myMoneyStatement(state,playerId,now=Date.now()){
 const transactions=[],pending=[],unconfirmed=[],refundsOwed=[];
 const compById=new Map((state.comps||[]).map(c=>[c.id,c]));
 const push=(account,type,amount,description,at=null,detail='',id='')=>{
  if(!Number.isSafeInteger(amount)||amount===0)return;
  transactions.push({id:account.id+':'+type+':'+(id||transactions.length),accountId:account.id,groupId:account.societyId,account:account.name,type,amount,description,at:instant(at),detail});
 };
 const fee=(account,amount,started,description,at=null)=>{
  if(!amount)return;
  if(started)push(account,'fee',-amount,description,at);
  else pending.push({id:account.id,groupId:account.societyId,name:account.name,amount});
 };
 const aggregate=(account,type,total,history,description,at)=>{
  if(!total)return;
  const known=history.filter(t=>Number.isSafeInteger(t.amountPence)&&t.amountPence>0);
  if(known.length&&known.reduce((n,t)=>n+t.amountPence,0)===total){
   for(const t of known)push(account,type,type==='payout'?-t.amountPence:t.amountPence,t.description||description,t.at||t.recordedAt,'',t.id);
  }else push(account,type,type==='payout'?-total:total,description,at,'Recorded total; individual transaction dates may be unavailable');
 };
 const prize=(account,p,comp)=>{
  // The configured release date is known; an unrecorded manual release is not.
  const release=comp?.resultsEmbargo?.enabled?instant(comp.resultsEmbargo.releaseAt):null;
  const closed=comp?.status==='completed'?instant(comp.statusChangedAt):null;
  const at=latest([release,closed]);
  push(account,'prize',money(p.amountPence??p.amount),p.reason||p.label||p.category||'Winnings',at&&Date.parse(at)<=now?at:null,at?'Result release / completion record':'',p.key);
 };
 // Standalone and Eclectic must never duplicate league money.
 for(const c of state.comps||[]){
  if(!paidStandaloneCompetition(c))continue;
  if(paidEclectic(c)){
   if(['deleted','draft'].includes(c.status))continue;
   const row=eclecticLedger(c,state,now)?.rows.find(r=>r.playerId===playerId);
   if(!row)continue;
   const receipt=c.dailyReceipts?.[playerId]||{};
   aggregate(c,'receipt',row.paid,[],'Entry fees received',receipt.daysAt);
   for(const refund of row.refunds)push(c,'refund',-refund.amount,'Entry refund',refund.at,refund.reason,refund.id);
   for(const d of row.refundableDays)refundsOwed.push({id:c.id+':'+d.id,name:c.name+' · '+d.name,amount:d.amount});
   for(const d of row.days)push(c,'fee',-row.entryPence,d.name+' · Round started',null,'Scheduled day; exact start time unavailable',d.id);
   for(const p of row.prizes)prize(c,p,c);
   aggregate(c,'payout',row.paidOut,[],'Winnings paid out',receipt.paidOutAt);
   continue;
  }
  if(!c.entries?.includes(playerId)&&!c.competitionReceipts?.[playerId])continue;
  const row=standaloneLedger(c,state,now)?.rows.find(r=>r.playerId===playerId);
  if(!row)continue;
  const r=c.competitionReceipts?.[playerId]||{},events=(state.audit||[]).filter(a=>a.compId===c.id&&a.playerId===playerId);
  aggregate(c,'receipt',row.paid,events.filter(a=>a.action==='COMPETITION FEES RECEIVED'),'Entry payment received',r.paidAt);
  for(const refund of row.refunds)push(c,'refund',-refund.amount,'Entry refund',refund.at,refund.reason,refund.id);
  if(row.refundOwed)refundsOwed.push({id:c.id,name:c.name,amount:row.refundOwed});
  const start=startEvidence(c,state,playerId);
  fee(c,row.fees,start.started||row.won>0,'Round started · Entry fee',start.at);
  for(const p of row.prizes)prize(c,p,c);
  aggregate(c,'payout',row.paidOut,events.filter(a=>a.action==='COMPETITION PRIZES PAID'),'Winnings paid out',r.paidOutAt);
 }
 for(const row of playerMoneySummaries(state,playerId,now)){
  const l=row.league;
  if(isSwindle(l)){
   const ledger=swindleFinance(l,state),r=ledger.balances.find(x=>x.playerId===playerId);
   if(!r)continue;
   if(!r.confirmed){unconfirmed.push(l.name);continue;}
   for(const t of r.history){
    if(t.type==='receipt')push(l,'receipt',t.amountPence,t.description,t.at,'',t.id);
    if(t.type==='payment')push(l,'payout',-t.amountPence,t.description,t.at,'',t.id);
    if(t.type==='prize-adjustment')push(l,'prize',t.amountPence,t.description,t.at,'',t.id);
   }
   if(r.opening?.amountPence)push(l,'payout',-r.opening.amountPence,'Opening recorded payouts',null,'Historical total');
   for(const charge of ledger.base?.charges||[])if(charge.playerId===playerId){
    const c=compById.get(charge.competitionId);
    push(l,'fee',-charge.amountPence,(c?.name||'Roll-up')+' · Entry fee',c?startEvidence(c,state,playerId).at:null,'',charge.key);
   }
   for(const p of r.prizes)prize(l,p,compById.get(p.competitionId));
   continue;
  }
  const entry=money(row.entryDuePence);
  const entryEvent=(l.moneyActivity||[]).filter(t=>t.type==='entry-status'&&t.playerId===playerId).sort((a,b)=>(Date.parse(b.at)||0)-(Date.parse(a.at)||0))[0];
  if(row.entryPaid)push(l,'receipt',entry,'League entry received',entryEvent?.paid?entryEvent.at:null,'Recorded entry status');
  const starts=(state.comps||[]).filter(c=>c.leagueId===l.id&&!['deleted','draft'].includes(c.status)).map(c=>startEvidence(c,state,playerId));
  fee(l,entry,starts.some(s=>s.started)||row.earnedPence>0,'League entry fee',earliest(starts.map(s=>s.at)));
  for(const p of row.prizes)prize(l,p,compById.get(p.compId));
  aggregate(l,'payout',row.paidPence,row.history,'Winnings paid out',latest(row.history.map(t=>t.at||t.recordedAt)));
 }
 // Undated rows are opening adjustments, not fabricated dated transactions.
 transactions.sort((a,b)=>(Date.parse(a.at)||0)-(Date.parse(b.at)||0)||priority[a.type]-priority[b.type]||a.id.localeCompare(b.id));
 let balance=0;
 for(const t of transactions){balance+=t.amount;t.balance=balance;}
 const total=type=>transactions.filter(t=>t.type===type).reduce((n,t)=>n+t.amount,0);
 return {transactions,pending,unconfirmed,refundsOwed,refundOwedTotal:refundsOwed.reduce((n,r)=>n+r.amount,0),paidIn:total('receipt'),refunded:-total('refund')||0,paidOut:-total('payout')||0,balance,undated:transactions.some(t=>!t.at),pendingTotal:pending.reduce((n,t)=>n+t.amount,0)};
}
