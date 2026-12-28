import {paidEclectic,eclecticLedger,pounds} from './eclecticMoney.js';
import {standaloneLedger} from './competitionMoney.js';
import{leaderboardPayoutLines}from'./leaderboardPayouts.js';
import{winterLeagueTable}from'./winterLeague.js';
import{leagueMoneyLedger}from'./leagueMoneyLedger.js';

const DAY=86400000,HOUR=3600000;
const at=value=>{const n=Date.parse(value);return Number.isFinite(n)?n:NaN};
const recent=(time,now)=>Number.isFinite(time)&&now>=time&&now-time<=2*DAY;

export function automaticUpdateEvents(state,adminGroupIds,now=Date.now()){
 const events=[];
 for(const c of state.comps||[]){
  if(!adminGroupIds.has(c.societyId)||['draft','cancelled','deleted'].includes(c.status))continue;
  const start=at(c.starts),end=at(c.ends),release=c.resultsEmbargo?.enabled?at(c.resultsEmbargo.releaseAt):end;
  if(recent(start,now)&&now<end)events.push({groupId:c.societyId,eventKey:`comp-live:${c.id}:${c.starts}`,title:`${c.name} is now live`,body:'Scoring is open.',audience:'group'});
  if(now<end&&end-now<=HOUR)events.push({groupId:c.societyId,eventKey:`comp-closing:${c.id}:${c.ends}`,title:`${c.name} closes soon`,body:'Scoring closes within the next hour.',audience:'group'});
  if(recent(end,now))events.push({groupId:c.societyId,eventKey:`comp-closed:${c.id}:${c.ends}`,title:`${c.name} has closed`,body:Number.isFinite(release)&&release>now?c.resultsEmbargo?.releaseMode==='manual'?'Official results will follow when the organiser releases them.':'Official results will follow at the scheduled release time.':'Scoring has closed.',audience:'group'});
  if(recent(release,now)){
   const lines=leaderboardPayoutLines(c,state,now).filter(line=>!line.startsWith('Comp Winners shown'));
   let body=lines.join('\n');
   const league=(state.leagues||[]).find(l=>l.id===c.leagueId);
   if(league)try{
    const table=winterLeagueTable(league,state,new Date(now)),week=table.weekly.find(w=>w.comp.id===c.id),winner=week?.rows?.[0],leader=table.table?.[0];
    const detail=[];
    if(winner)detail.push(`Week winner: ${winner.teamName} · ${winner.points} pts`);
    if(leader)detail.push(`League leader: ${leader.name} · ${leader.total} pts`);
    const cuts=(week?.rows||[]).filter(r=>r.cut>0).map(r=>`${r.teamName} ${r.cut.toFixed(1)} shot${r.cut===1?'':'s'}`);
    if(cuts.length)detail.push(`League handicap adjustments: ${cuts.join(', ')}`);
    body=[...detail,...lines].join('\n');
   }catch{}
   events.push({groupId:c.societyId,eventKey:`results-released:${c.id}:${c.resultsEmbargo?.releaseAt||c.ends}`,title:`${c.name} · official results released`,body:body||'The official results are now available in Results.',audience:'group'});
   if(league)try{const ledger=leagueMoneyLedger(state,league,now);for(const prize of ledger.payouts.filter(item=>item.compId===c.id)){const balance=ledger.balances.get(prize.playerId);events.push({groupId:c.societyId,eventKey:`money-earned:${league.id}:${prize.key}`,title:'Your prize fund has increased',body:`${prize.reason}: £${Number(prize.amount).toFixed(2)}. GGC now shows £${((balance?.owedPence||0)/100).toFixed(2)} owed to you.`,audience:'member',targetPlayerId:prize.playerId});}}catch{}
  }
  // Private notifications use the recorded gross entry amount, never the
  // reduced prize contribution. Stable keys prevent duplicate notifications.
  const receipts=paidEclectic(c)?c.dailyReceipts:c.competitionReceipts;
  let ledger=null;
  if(Object.values(receipts||{}).some(r=>recent(at(r.paidAt||r.daysAt),now)||recent(at(r.paidOutAt),now)||(r.refunds||[]).some(refund=>recent(at(refund.at),now))))try{ledger=paidEclectic(c)?eclecticLedger(c,state,now):standaloneLedger(c,state,now);}catch{}
  for(const row of ledger?.rows||[]){
   const receipt=paidEclectic(c)?c.dailyReceipts?.[row.playerId]:c.competitionReceipts?.[row.playerId];
   const feeAt=receipt?.paidAt||receipt?.daysAt;
   if(row.paid>0&&recent(at(feeAt),now))events.push({groupId:c.societyId,eventKey:`comp-entry-paid:${c.id}:${row.playerId}:${row.paid}:${feeAt}`,title:`${c.name} · entry fee ${row.due===0?'paid':'payment recorded'}`,body:`${pounds(row.paid)} recorded as received. ${row.due===0?'Your entry fee is paid.':pounds(row.due)+' still due.'} See My Money.`,audience:'member',targetPlayerId:row.playerId});
   for(const refund of row.refunds||[])if(recent(at(refund.at),now))events.push({groupId:c.societyId,eventKey:`comp-refund:${c.id}:${row.playerId}:${refund.id}`,title:`${c.name} · entry refund recorded`,body:`${pounds(refund.amount)} recorded as refunded to you. See My Money.`,audience:'member',targetPlayerId:row.playerId});
   const payoutAt=receipt?.paidOutAt;
   if(row.paidOut>0&&recent(at(payoutAt),now))events.push({groupId:c.societyId,eventKey:`comp-prize-paid:${c.id}:${row.playerId}:${row.paidOut}:${payoutAt}`,title:`${c.name} · prize payment recorded`,body:`${pounds(row.paidOut)} recorded as paid to you. See My Money.`,audience:'member',targetPlayerId:row.playerId});
  }
  for(const playerId of c.invites||[])events.push({groupId:c.societyId,eventKey:`comp-invite:${c.id}:${playerId}`,title:`You were invited to ${c.name}`,body:'Open Competitions to accept or decline the invitation.',audience:'member',targetPlayerId:playerId});
 }
 for(const league of state.leagues||[]){if(league.recordType==='matchplay-series'||!adminGroupIds.has(league.societyId))continue;for(const activity of league.moneyActivity||[]){const time=at(activity.at);if(!recent(time,now))continue;if(activity.type==='entry-status')events.push({groupId:league.societyId,eventKey:`money-entry:${league.id}:${activity.id}`,title:`${league.name} · entry payment updated`,body:activity.paid?'Your entry fee has been marked as paid.':'Your entry fee is now marked as outstanding.',audience:'member',targetPlayerId:activity.playerId});if(activity.type==='payout')events.push({groupId:league.societyId,eventKey:`money-payment:${league.id}:${activity.id}`,title:`${league.name} · prize payment recorded`,body:`£${((Number(activity.amountPence)||0)/100).toFixed(2)} has been recorded as paid to you.`,audience:'member',targetPlayerId:activity.playerId});}}
 return events;
}

export async function publishAutomaticUpdates(client,events){
 for(const event of events){
  const{error}=await client.rpc('ggc_publish_automatic_update',{p_group_id:event.groupId,p_event_key:event.eventKey,p_title:event.title,p_body:event.body||'',p_audience:event.audience||'group',p_target_player_id:event.targetPlayerId||null});
  if(error&&!String(error.message||'').includes('ADMIN_REQUIRED'))throw error;
 }
}
