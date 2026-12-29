import {competitionEntryPence,runningCostPence,refundTransactions} from './competitionFees.js';
import {eclecticPots,eclecticMoneySettings,splitPennies} from './eclecticMoneySettings.js';
import {scoreCard} from './scoring.js';
import {activeEclecticDay,scoringWindowError} from './roundSchedule.js';
import {prepareEclecticDay} from './eclectic.js';
import {publicVisibility} from './resultVisibility.js';

export const paidEclectic = c => c?.format==='eclectic' && Number.isInteger(c.dailyEntryPence) && c.dailyEntryPence>0;
// Standalone competition accounts are never part of league reconciliation.
export const paidEclecticCompetitionsForGroup = (state,groupId) => (state.comps||[]).filter(c=>
 !!groupId && c.societyId===groupId && !c.leagueId && paidEclectic(c) && !['draft','deleted'].includes(c.status) && (c.status!=='cancelled'||Object.values(c.dailyReceipts||{}).some(r=>r.days?.length||r.paidOut||r.refunds?.length))
);
export const pounds = pence => '£'+(pence/100).toFixed(2);

export function startPaidDay(card,c,now=Date.now()) {
 const day=activeEclecticDay(c,now);
 if(!paidEclectic(c)||!day||scoringWindowError(c,now))throw Error('No paid round is open.');
 const prepared=prepareEclecticDay(card,c,now);
 const starts=prepared.eclecticStarts||[];
 if(starts.includes(day.id))return prepared;
 return {...prepared,eclecticStarts:[...starts,day.id],updatedAt:new Date(now).toISOString()};
}

const categories=eclecticPots;
export function eclecticLedger(c,state,now=Date.now()) {
 if(!paidEclectic(c))return null;
 const closed=(c.status==='completed'||(['scheduled','live'].includes(c.status)&&now>=Date.parse(c.ends)))
   && !publicVisibility(c,now).provisional;
 const settings=eclecticMoneySettings(c);
 const rows=[];
 const cards=(state.cards||[]).filter(card=>card.compId===c.id&&!card.mergedIntoCardId);
 for(const playerId of new Set([...cards.map(card=>card.playerId),...Object.keys(c.dailyReceipts||{})])){
  const card=cards.find(card=>card.playerId===playerId);
  const receipt=c.dailyReceipts?.[playerId];
  const startedDays=c.roundSchedule.filter(d=>card?.eclecticStarts?.includes(d.id)||receipt?.days?.includes(d.id));
  if(!startedDays.length&&!receipt?.paidOut)continue;
  const days=startedDays.filter(d=>!d.cancelled&&c.status!=='cancelled');
  const cancelledDays=startedDays.filter(d=>!days.includes(d));
  const name=state.players.find(p=>p.id===playerId)?.name||'Golfer';
  const entryPence=competitionEntryPence(c),fees=days.length*entryPence;
  const paid=startedDays.filter(d=>receipt?.days?.includes(d.id)).length*entryPence;
  const refunds=refundTransactions(receipt);
  const refunded=refunds.reduce((n,r)=>n+r.amount,0);
  const refundableDays=cancelledDays.filter(d=>receipt?.days?.includes(d.id)).map(d=>({...d,amount:Math.max(0,entryPence-refunds.filter(r=>r.dayId===d.id).reduce((n,r)=>n+r.amount,0))})).filter(d=>d.amount>0);
  const refundOwed=refundableDays.reduce((n,d)=>n+d.amount,0);
  const due=days.filter(d=>!receipt?.days?.includes(d.id)).length*entryPence;
  const row={playerId,name,days,startedDays,cancelledDays,fees,paid,due,refunds,refunded,refundOwed,refundableDays,entryPence,costPence:days.length*runningCostPence(c),won:0,prizes:[],scores:[],scoreHoles:[]};
  if(closed && card?.eclecticRounds?.length){
   const result=scoreCard(card,c,state);
   row.scores=categories.map(([,label,from,to],index)=>{
    const holes=result.holes.slice(from,to);
    if(holes.length!==to-from||holes.some(h=>!h.gross))return null;
    row.scoreHoles[index]=holes.map(h=>c.eclecticScoring==='gross'?h.gross:h.net);
    return row.scoreHoles[index].reduce((sum,v)=>sum+v,0);
   });
  }
  rows.push(row);
 }
 const starts=rows.reduce((n,r)=>n+r.days.length,0);
 const claimed=new Set();
 const compare=(a,b,index)=>{
  const difference=a.scores[index]-b.scores[index];if(difference||settings.ties!=='countback')return difference;
  for(const n of [9,6,3,1]){
   if(n>=a.scoreHoles[index].length)continue;
   const sum=row=>row.scoreHoles[index].slice(-n).reduce((total,v)=>total+v,0);
   const diff=sum(a)-sum(b);if(diff)return diff;
  }
  return 0;
 };
 const prizes=[];
 const ordered=categories.map(([key,label],index)=>({key,label,index,config:settings.pots[key]}))
  .sort((a,b)=>settings.allowMultiple?a.index-b.index:b.config.pence-a.config.pence||a.index-b.index);
 for(const {key,label,index,config} of ordered){
  const pot=starts*config.pence;
  if(!config.pence)continue;
  const eligible=rows.filter(r=>Number.isFinite(r.scores[index])&&(!claimed.has(r.playerId)||settings.allowMultiple))
   .sort((a,b)=>compare(a,b,index)||(a.playerId<b.playerId?-1:1));
  const amounts=splitPennies(pot,config.places.slice(0,Math.min(eligible.length,config.places.filter(p=>p>0).length)));
  const awards=[];
  let position=0;
  while(position<eligible.length && position<amounts.length){
   let next=position+1;
   while(next<eligible.length&&compare(eligible[position],eligible[next],index)===0)next++;
   const tied=eligible.slice(position,next).sort((a,b)=>a.playerId<b.playerId?-1:1);
   const shared=splitPennies(amounts.slice(position,next).reduce((n,v)=>n+v,0),tied.map(()=>1));
   tied.forEach((row,i)=>{
    const amount=shared[i];
    if(amount>0){row.won+=amount;row.prizes.push({label,amount});claimed.add(row.playerId);awards.push({name:row.name,amount});}
   });
   position=next;
  }
  prizes.push({key,label,pot,awards});
 }
 prizes.sort((a,b)=>categories.findIndex(([key])=>key===a.key)-categories.findIndex(([key])=>key===b.key));
 for(const row of rows){
  row.paidOut=c.dailyReceipts?.[row.playerId]?.paidOut||0;
  row.balance=row.won-row.paidOut-row.fees+row.paid-row.refunded;
 }
 return {closed,starts,fund:starts*c.dailyEntryPence,runningCosts:starts*runningCostPence(c),prizes,rows};
}

// Cancelling a paid day keeps all original start IDs, scores and receipts.
// The cancellation changes entitlement only; a refund is recorded separately.
function dailyAccountAdmin(state,c,adminId){
 const group=state.societies?.find(s=>s.id===c?.societyId);
 return !!group&&(group.ownerId===adminId||group.admins?.includes(adminId));
}
export function cancelEclecticDay(state,{compId,dayId,adminId,at,id}){
 const c=state.comps.find(x=>x.id===compId);
 if(!paidEclectic(c)||!dailyAccountAdmin(state,c,adminId)||!['scheduled','live','draft'].includes(c.status))throw Error('Only group administrators can cancel a day in an open paid event.');
 if(Object.values(c.dailyReceipts||{}).some(r=>r.paidOut>0))throw Error('Reconcile recorded prize payments before cancelling a day.');
 const day=c.roundSchedule.find(d=>d.id===dayId);
 if(!day)throw Error('Round not found.');
 if(day.cancelled)return state;
 return {...state,comps:state.comps.map(x=>x.id===compId?{...x,roundSchedule:x.roundSchedule.map(d=>d.id===dayId?{...d,cancelled:true,cancelledAt:at,cancelledBy:adminId}:d),updatedAt:at}:x),audit:[...(state.audit||[]),{id,compId,dayId,societyId:c.societyId,editedById:adminId,action:'ECLECTIC DAY CANCELLED',at}]};
}
export function recordEclecticCancellationRefund(state,{compId,playerId,dayId,adminId,amount,id,at}){
 const c=state.comps.find(x=>x.id===compId);
 if(!paidEclectic(c)||!dailyAccountAdmin(state,c,adminId)||!id||!Number.isSafeInteger(amount)||amount<=0)return state;
 const row=eclecticLedger(c,state)?.rows.find(r=>r.playerId===playerId);
 const day=row?.refundableDays.find(d=>d.id===dayId),receipt=c.dailyReceipts?.[playerId];
 if(!day||day.amount!==amount||refundTransactions(receipt).some(r=>r.id===id))return state;
 const refunds=[...refundTransactions(receipt),{id,dayId,amount,reason:'Competition round cancelled',at,by:adminId}];
 return {...state,comps:state.comps.map(x=>x.id===compId?{...x,dailyReceipts:{...x.dailyReceipts,[playerId]:{...receipt,refunds}},updatedAt:at}:x),audit:[...(state.audit||[]),{id,compId,playerId,dayId,societyId:c.societyId,editedById:adminId,action:'ECLECTIC ENTRY REFUND',amountPence:amount,at}]};
}
