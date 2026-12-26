import {seasonStandings,seasonEventRows,canonicalSeasonState} from './seasonCompetition.js';
import {publicVisibility} from './resultVisibility.js';
import {competitionCourse} from './competitionCourse.js';
import {scoreCard} from './scoring.js';
const cents=n=>Math.max(0,Math.round((Number(n)||0)*100));
export function splitPence(amount,ids){const sorted=[...new Set(ids)].sort();return sorted.map((id,i)=>({playerId:id,amountPence:Math.floor(amount/sorted.length)+(i<amount%sorted.length?1:0)}))}
export function seasonMoneyLedger(state,league,now=Date.now()){
 const cfg={entryFee:0,runningCostPerPlayer:0,twosFee:0,weeklyPrizePerPlayer:0,finalFirst:60,...league.moneySettings};
 const members=(league.memberIds||[]).map(id=>state.players.find(p=>p.id===id)).filter(Boolean),payouts=[],twosLedger=[];
 const scheduled=state.comps.filter(c=>c.leagueId===league.id&&!['cancelled','deleted'].includes(c.status)).sort((a,b)=>(Date.parse(a.starts)||0)-(Date.parse(b.starts)||0)||a.id.localeCompare(b.id));
 const excluded=new Set(league.oomSettings?.excludedCompIds||[]);
 const final=c=>['complete','completed'].includes(c.status)&&!publicVisibility(c,now).provisional;
 const slots=Math.max(scheduled.length,(league.targetCompetitions||0)-state.comps.filter(c=>c.leagueId===league.id&&c.status==='cancelled').length,1);
 const winners=scheduled.map((c,i)=>seasonEventRows(league,c,state,i,scheduled.length,now).filter(r=>r.position===1));
 const teamSize=Math.max(1,...[...(league.batchPairs||[]),...(league.teams||[]),...(league.roundGroups||[])].map(t=>(t.ids||t.memberIds||t.playerIds||[]).length));
 const runningCosts=Math.min(cents(cfg.entryFee),cents(cfg.runningCostPerPlayer))*members.length;
 const entryFund=cents(cfg.entryFee)*members.length-runningCosts,twosFund=cents(cfg.twosFee)*members.length;
 const eventPot=cents(cfg.weeklyPrizePerPlayer)*teamSize;
 const weeklyCommitted=Math.min(entryFund,eventPot*slots),eventBudget=Math.min(eventPot,Math.floor(entryFund/slots));
 const add=(key,reason,amount,ids,compId)=>{for(const share of splitPence(amount,ids)){const p=state.players.find(p=>p.id===share.playerId);if(p&&share.amountPence)payouts.push({key:`${key}-${p.id}`,playerId:p.id,name:p.name,reason,amount:share.amountPence/100,compId})}};
 let carry=0;
 for(const [index,c] of scheduled.entries()){
  if(!final(c)||excluded.has(c.id))continue;
  if(winners[index].length)add(`week-${c.id}`,`${c.name} winner`,eventBudget,winners[index].flatMap(r=>r.memberIds),c.id);
  // A later event waits for earlier events to close, so carry cannot be paid twice.
  if(scheduled.slice(0,index).some(previous=>!final(previous)&&!excluded.has(previous.id)))continue;
  carry+=Math.floor(twosFund/slots)+(index<twosFund%slots?1:0);
  const projected=canonicalSeasonState(c,state),{holes}=competitionCourse(c,state),indexes=holes.map((_,i)=>i).filter(i=>c.holesMode==='front9'?i<9:c.holesMode==='back9'?i>=9:true),hits=[];
  for(const card of projected.cards.filter(card=>card.compId===c.id&&card.submitted&&c.entries?.includes(card.playerId))){
   if(scoreCard(card,c,projected).complete!==indexes.length)continue;
   for(const i of indexes)if(Number(card.gross?.[i])===2)hits.push({playerId:card.playerId,hole:i+1});
  }
  const pot=carry;
  if(hits.length){const allocations=new Map();for(const [i,hit] of hits.entries()){
   const amount=Math.floor(carry/hits.length)+(i<carry%hits.length?1:0),team=[...(league.teams||[]),...(league.batchPairs||[])].find(t=>t.shareTwos&&(t.memberIds||t.ids||[]).includes(hit.playerId));
   for(const share of splitPence(amount,team?.memberIds||team?.ids||[hit.playerId]))allocations.set(share.playerId,(allocations.get(share.playerId)||0)+share.amountPence);
  }
  for(const[id,amount]of allocations)add(`twos-${c.id}`,`${c.name} 2s`,amount,[id],c.id);carry=0;}
  twosLedger.push({competition:c,potPence:pot,hits,carryPence:carry});
 }
 const standings=seasonStandings(league,state,{now}),complete=scheduled.length>=slots&&scheduled.every(c=>excluded.has(c.id)||final(c));
 const finalPot=entryFund-weeklyCommitted;
 if(complete){const rows=standings.rows.filter(r=>r.eligible),first=Math.max(0,Math.min(100,Number(cfg.finalFirst)||0));
  for(const row of rows){const ties=rows.filter(r=>r.position===row.position);let budget=0;
   for(let i=row.position-1;i<row.position-1+ties.length;i++)budget+=i===0?Math.round(finalPot*first/100):i===1?finalPot-Math.round(finalPot*first/100):0;
   const at=ties.indexOf(row),amount=Math.floor(budget/ties.length)+(at<budget%ties.length?1:0);
   add(`season-${league.id}`,`Season place ${row.position}`,amount,row.memberIds);
  }
 }
 const balances=new Map(members.map(p=>[p.id,{playerId:p.id,name:p.name,earnedPence:0,paidPence:0,prizes:[],history:[]}])) ;
 for(const prize of payouts){const row=balances.get(prize.playerId);if(!row)continue;row.earnedPence+=cents(prize.amount);const paid=league.moneyPaidOut?.[prize.key]?cents(prize.amount):Math.min(cents(prize.amount),cents(league.moneyPayoutPayments?.[prize.key]));row.paidPence+=paid;row.prizes.push({...prize,amountPence:cents(prize.amount),paidPence:paid});}
 for(const payment of Object.values(league.moneyPaymentsById||{})){const row=balances.get(payment.playerId);if(row){row.paidPence+=cents(payment.amountPence/100);row.history.push(payment)}}
 for(const row of balances.values()){let paid=row.paidPence;row.prizes=row.prizes.map(prize=>{const allocated=Math.min(prize.amountPence,paid);paid-=allocated;return {...prize,displayPaidPence:allocated,owedPence:prize.amountPence-allocated}});row.owedPence=Math.max(0,row.earnedPence-row.paidPence);row.overpaidPence=Math.max(0,row.paidPence-row.earnedPence)}
 const received=members.filter(p=>league.moneyPaidIn?.[p.id]).length*(cents(cfg.entryFee)+cents(cfg.twosFee));
 return {cfg,members,payouts,balances,entryPaid:league.moneyPaidIn||{},entryDuePence:cents(cfg.entryFee)+cents(cfg.twosFee),forecast:{entryFund:entryFund/100,...(runningCosts?{runningCosts:runningCosts/100}:{}),twosFund:twosFund/100,weeklyPrizeFund:weeklyCommitted/100,seasonEndingFund:finalPot/100},pots:{leaguePot:finalPot/100},twosLedger,complete,receivedPence:received,bankPence:received-[...balances.values()].reduce((n,r)=>n+r.paidPence,0),unallocatedPence:entryFund-payouts.filter(p=>!p.key.startsWith('twos-')).reduce((n,p)=>n+cents(p.amount),0),overBudget:eventPot*slots>entryFund};
}
