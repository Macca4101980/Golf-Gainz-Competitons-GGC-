import {swindleMoneyLedger} from './swindle.js';
import {isHistoricalSwindle,historicalSwindleTables} from './historicalSwindle.js';

export const SWINDLE_FUNDS=['general','season','hole-in-one','joining','charity','blobs'];
export function swindleFinance(league,state){
 const archived=isHistoricalSwindle(league),base=archived?null:swindleMoneyLedger(league,state);
 const transactions=Object.values(league.swindleTransactionsById||{}).filter(t=>!t.voided);
 const adjustments=transactions.filter(t=>t.type==='prize-adjustment');
 const prizes=archived?historicalSwindleTables(league,state).results.filter(r=>r.cashWonPence>0).map(r=>({key:`archive:${r.competitionId}:${r.playerId}`,competitionId:r.competitionId,playerId:r.playerId,amountPence:r.cashWonPence,category:'Recorded winnings'})):base.prizes;
 const members=[...new Set([...(league.memberIds||[]),...prizes.map(p=>p.playerId),...transactions.map(t=>t.playerId).filter(Boolean)])];
 const sum=rows=>rows.reduce((n,t)=>n+t.amountPence,0);
 const balances=members.map(playerId=>{
  const history=transactions.filter(t=>t.playerId===playerId),opening=league.swindleOpeningPaidById?.[playerId];
  const earnedPence=prizes.filter(p=>p.playerId===playerId).reduce((n,p)=>n+p.amountPence,0)+sum(adjustments.filter(t=>t.playerId===playerId));
  const confirmed=!archived||Number.isSafeInteger(opening?.amountPence);
  const paidPence=(opening?.amountPence||0)+sum(history.filter(t=>t.type==='payment'));
  return {...base?.balances.find(r=>r.playerId===playerId),playerId,name:state.players.find(p=>p.id===playerId)?.name||'Golfer',earnedPence,paidPence:confirmed?paidPence:null,confirmed,owedPence:confirmed?Math.max(0,earnedPence-paidPence):null,overpaidPence:confirmed?Math.max(0,paidPence-earnedPence):null,opening,history,prizes:prizes.filter(p=>p.playerId===playerId)};
 }).sort((a,b)=>a.name.localeCompare(b.name));
 return {archived,base,balances,prizes,transactions,allTransactions:Object.values(league.swindleTransactionsById||{}),receivedPence:sum(transactions.filter(t=>t.type==='receipt')),paidPence:sum(transactions.filter(t=>t.type==='payment')),expensesPence:sum(transactions.filter(t=>t.type==='expense'))};
}
export function makeSwindleFinanceTransaction({league,state,actor,...input}){
 const funds=[...SWINDLE_FUNDS,...Object.keys(league.swindleCustomFunds||{})];
 if(!actor||!['receipt','payment','expense','prize-adjustment'].includes(input.type)||!Number.isSafeInteger(input.amountPence)||input.amountPence===0||(input.type!=='prize-adjustment'&&input.amountPence<0)||!input.description?.trim()||!funds.includes(input.fund||'general'))throw Error('Enter a valid amount, fund and description.');
 if(input.type!=='expense'&&!state.players.some(p=>p.id===input.playerId))throw Error('Choose a golfer.');
 if(input.type==='prize-adjustment'){const current=swindleFinance(league,state).balances.find(r=>r.playerId===input.playerId)?.earnedPence||0;if(current+input.amountPence<0)throw Error('A prize adjustment cannot make winnings negative.');}
 if(input.type==='payment'){
  const row=swindleFinance(league,state).balances.find(r=>r.playerId===input.playerId);
  if(!row?.confirmed)throw Error('Confirm the historical paid amount first.');
  if(input.amountPence>row.owedPence)throw Error('Payment exceeds the amount owed.');
 }
 const group=state.societies.find(g=>g.id===league.societyId);
 if(group?.ownerId!==actor&&!group?.admins?.includes(actor))throw Error('Only Group administrators can record money.');
 return {...input,id:crypto.randomUUID(),fund:input.fund||'general',recordedBy:actor,at:new Date().toISOString()};
}

export function swindleFinancePlayerSummary(league,state,playerId){
 const ledger=swindleFinance(league,state),row=ledger.balances.find(r=>r.playerId===playerId);
 let paid=row?.paidPence||0;
 const prizes=(row?.prizes||[]).map(p=>{const allocated=Math.min(p.amountPence,paid);paid-=allocated;return {...p,key:p.key||`${p.competitionId}:${p.category}:${playerId}`,reason:`${state.comps.find(c=>c.id===p.competitionId)?.name||'Prize'} · ${p.category}`,displayPaidPence:row?.confirmed?allocated:null,owedPence:row?.confirmed?Math.max(0,p.amountPence-allocated):null};});
 return {league,archived:ledger.archived,entryPaid:!ledger.archived&&(row?.outstandingPence||0)===0,entryDuePence:ledger.archived?null:row?.outstandingPence||0,earnedPence:row?.earnedPence||0,paidPence:row?.paidPence,owedPence:row?.owedPence,prizes,history:row?.history||[]};
}
