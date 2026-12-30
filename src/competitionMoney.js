import {competitionEntryPence,competitionPrizeEntryPence,runningCostPence,moneyPence as pence,competitionPlayerCharges,competitionFeeFunds,refundTransactions,refundedPence} from './competitionFees.js';
import {paidEclectic} from './eclecticMoney.js';
import {splitPennies} from './eclecticMoneySettings.js';
import {canonicalCompetitionState,FORMAT_RULES,scoreCard,pairScore,compareLeaderboardResults,fourballMatchResult,normaliseBlindPairIds} from './scoring.js';
import {groupLeaderboard,isGroupFormat,GROUP_FORMAT_RULES} from './groupScoring.js';
import {matchPlayResult,sharedBallMatchResult,nassauResult,skinsResult,splitSixesResult,quotaResult} from './advancedScoring.js';
import {competitionPairs} from './pairing.js';
import {competitionCourse} from './competitionCourse.js';
import {activeHoleIndexes,finaliseCompetitionState,cardHasPlayerActivity} from './competitionFinalisation.js';
import {publicVisibility} from './resultVisibility.js';

const receiptPence=value=>Number.isSafeInteger(value)&&value>=0?value:0;
const ids=values=>[...new Set((values||[]).filter(Boolean))];
export const standaloneCompetition = c=>!!c&&!c.leagueId&&!c.matchplaySeriesId&&!c.teamEventId&&!c.interClubSeriesId;
export const paidStandaloneCompetition = c=>standaloneCompetition(c)&&!['draft','deleted'].includes(c.status)&&(c.status==='cancelled'?Object.values(c.competitionReceipts||{}).some(r=>receiptPence(r.paid)>0):paidEclectic(c)||pence(c.fee)>0||(c.twoClub&&pence(c.twoFee)>0)||Object.values(c.competitionReceipts||{}).some(r=>receiptPence(r.paid)>0));
export const competitionMoneyForGroup = (state,groupId)=>(state.comps||[]).filter(c=>!!groupId&&c.societyId===groupId&&paidStandaloneCompetition(c));
const isClosed=(c,now)=>(c.status==='completed'||(['live','scheduled'].includes(c.status||'live')&&now>=Date.parse(c.ends)))&&!publicVisibility(c,now).provisional;

// Rank using the same score engines and team ordering as Results. Matchplay
// awards only when decided; partial rounds never become low-score winners.
function standings(c,state,indexes){
 const target=indexes.length, format=c.format, lower=FORMAT_RULES[format]?.lowerWins;
 const rank=(a,b)=>lower?a.rankValue-b.rankValue:b.rankValue-a.rankValue;
 const completed=r=>target>0&&r.complete===target&&!r.noReturn&&Number.isFinite(r.rankValue);
 const cards=state.cards.filter(card=>card.compId===c.id&&!card.mergedIntoCardId&&c.entries.includes(card.playerId));
 const individual=card=>({...scoreCard(card,c,state),ids:[card.playerId]});
 const matchRows=(sides,winner,complete)=>complete&&winner!=null?[{ids:sides[winner]},{ids:sides[1-winner]}]:[];
 if(format==='matchplay'){const m=matchPlayResult(c,state);return m?matchRows(m.rows.map(r=>[r.player.id]),m.winner,m.complete):[];}
 if(format==='foursomes-match'){const m=sharedBallMatchResult(c,state);return m?matchRows(m.teams.map(t=>t.playerIds),m.winner,m.complete):[];}
 if(['4bbb-match','fourball-match'].includes(format)){
  const pairs=competitionPairs(c);if(pairs.length!==2)return [];
  const m=fourballMatchResult(pairs[0],pairs[1],c,state);return matchRows(pairs.map(p=>p.ids),m.up>0?0:m.up<0?1:null,m.decided);
 }
 if(format==='nassau'){const m=nassauResult(c,state);return m?matchRows(m.rows.map(r=>[r.player.id]),m.overall.winner,m.played===target):[];}
 if(format==='skins'){const m=skinsResult(c,state);return m.played===target?m.rows.filter(r=>r.skins>0).map(r=>({...r,ids:[r.player.id]})):[];}
 if(format==='sixes'){const m=splitSixesResult(c,state);return m.played===target?m.rows.map(r=>({...r,ids:[r.player.id]})):[];}
 if(isGroupFormat(format))return groupLeaderboard(c,state).filter(completed).map(r=>({...r,ids:r.playerIds}));
 if(format==='blind-pairs')return (c.blindDraw?.pairs||[]).map(pair=>{
  const members=normaliseBlindPairIds(pair),rs=members.map(id=>cards.find(card=>card.playerId===id)).filter(Boolean).map(individual);
  return members.length===2&&rs.length===2&&rs.every(completed)?{ids:members,rankValue:rs.reduce((n,r)=>n+r.points,0)}:null;
 }).filter(Boolean).sort(rank);
 if(FORMAT_RULES[format]?.category==='pairs')return competitionPairs(c).map(p=>({...pairScore(p,c,state),ids:p.ids})).filter(completed).sort(rank);
 if(!FORMAT_RULES[format]?.verified)return [];
 return cards.map(card=>format==='quota'?{...quotaResult(card,c,state),ids:[card.playerId]}:individual(card))
  .filter(r=>format==='flag'?!!r.flagResult?.hole||r.flagResult?.completed18:completed(r)&&cardHasPlayerActivity(cards.find(card=>card.playerId===r.ids[0]),c))
  .sort((a,b)=>format==='quota'?rank(a,b):compareLeaderboardResults(a,b,format));
}
function sideScore(r,c,start){
 const holes=(r.holes||[]).slice(start,start+9);if(holes.length!==9||holes.some(h=>!h))return null;
 if(isGroupFormat(c.format)&&GROUP_FORMAT_RULES[c.format]?.mode==='team-gross')return holes.reduce((n,h)=>n+h.gross,0);
 const key=FORMAT_RULES[c.format]?.category==='pairs'?'value':({'gross-stroke':'gross',stroke:'net','max-score':'net',eclectic:c.eclecticScoring==='gross'?'gross':'net','par-bogey':'bogey','modified-stableford':'modifiedPoints',waltz:'waltzPoints'}[c.format]||'points');
 if(holes.some(h=>!Number.isFinite(h[key])))return null;
 return holes.reduce((n,h)=>n+h[key],0);
}

export function standaloneLedger(c,state,now=Date.now()){
 if(!paidStandaloneCompetition(c)||paidEclectic(c))return null;
 state=canonicalCompetitionState(c,state);
 const entrants=ids(c.entries),entryPence=competitionEntryPence(c),costPence=runningCostPence(c),prizeEntryPence=competitionPrizeEntryPence(c),twoPence=c.twoClub?pence(c.twoFee):0;
 const rows=ids([...entrants,...Object.keys(c.competitionReceipts||{})]).map(playerId=>{
  const receipt=c.competitionReceipts?.[playerId];const charges=competitionPlayerCharges(c,playerId),fees=charges.total;
  const paid=receiptPence(receipt?.paid),paidOut=receiptPence(receipt?.paidOut),refunded=refundedPence(receipt),netPaid=paid-refunded;
  return {playerId,name:state.players.find(p=>p.id===playerId)?.name||'Unknown golfer',fees,costPence:charges.cost,paid,paidOut,refunded,netPaid,refundable:Math.max(0,netPaid),refunds:refundTransactions(receipt),due:Math.max(0,fees-netPaid),won:0,prizes:[]};
 });
 const rowById=new Map(rows.map(r=>[r.playerId,r])),closed=isClosed(c,now),funds=competitionFeeFunds(c),fund=funds.prize,twosFund=funds.twos;
 const holeCount=competitionCourse(c,state).holes.length;
 const indexes=activeHoleIndexes(c,holeCount).filter(i=>i<holeCount);
 const scoring=closed?finaliseCompetitionState(c,{...state,cards:(state.cards||[]).filter(card=>!card.mergedIntoCardId)},{at:c.statusChangedAt||c.ends||new Date(now).toISOString()}):state;
 const ranked=closed?standings({...c,entries:entrants},scoring,indexes).filter(r=>r.ids?.length&&ids(r.ids).every(id=>entrants.includes(id))):[];
 const prizes=[];
 function award(label,pot,members,weights=members.map(()=>1)){
  if(!pot)return;
  const awards=[];const amounts=splitPennies(pot,weights);
  members.forEach((id,i)=>{const row=rowById.get(id),amount=amounts[i];if(!row||!amount)return;row.won+=amount;row.prizes.push({label,amount});awards.push({name:row.name,amount});});
  prizes.push({label,pot,awards});
 }
 const weights=[c.payouts?.overall??100,c.payouts?.front9||0,c.payouts?.back9||0].map(n=>Math.max(0,+n||0));
 const pots=splitPennies(fund,weights);
 const split=c.overallSplit||{first:100,second:0,third:0};
 const places=splitPennies(pots[0],[split.first,split.second,split.third].map(n=>Math.max(0,+n||0)));
 if(c.competitionRulesVersion===2&&closed){
  // Combine place pots occupied by equal scores, then split equally between sides, then players.
  const compare=(a,b)=>{
   if(!Number.isFinite(a.rankValue)||!Number.isFinite(b.rankValue))return 1;
   const d=a.rankValue-b.rankValue;if(d||c.resultTiePolicy!=='countback')return d;
   if(!a.holes||!b.holes)return 0;
   const key=FORMAT_RULES[c.format]?.category==='pairs'?'value':({'gross-stroke':'gross',stroke:'net','max-score':'net',eclectic:c.eclecticScoring==='gross'?'gross':'net','par-bogey':'bogey','modified-stableford':'modifiedPoints',waltz:'waltzPoints'}[c.format]||'points');
   const lower=FORMAT_RULES[c.format]?.lowerWins;
   for(const n of [9,6,3,1]){if(n>=indexes.length)continue;const sum=r=>indexes.slice(-n).reduce((v,i)=>v+Number(r.holes[i]?.[key]??0),0);const delta=sum(a)-sum(b);if(delta)return lower?delta:-delta;}
   return 0;
  };
  // Match winners have no numeric rank; never treat them as equal.
  if(c.resultTiePolicy==='countback'&&ranked.every(r=>Number.isFinite(r.rankValue)))ranked.sort((a,b)=>a.rankValue===b.rankValue?compare(a,b):0);
  let i=0;while(i<places.length){
   if(!ranked[i]){award(['Overall · 1st','Overall · 2nd','Overall · 3rd'][i],places[i],[]);i++;continue}
   let j=i+1;while(j<ranked.length&&compare(ranked[i],ranked[j])===0)j++;
   const tied=ranked.slice(i,j).map(r=>ids(r.ids).sort()).sort((a,b)=>a.join(':').localeCompare(b.join(':')));
   const pot=places.slice(i,j).reduce((a,b)=>a+b,0);
   const shares=splitPennies(pot,tied.map(()=>1));
   const distribution=tied.flatMap((team,k)=>splitPennies(shares[k],team.map(()=>1)));
   award(j-i>1?'Overall · Tied '+(i+1):['Overall · 1st','Overall · 2nd','Overall · 3rd'][i],pot,tied.flat(),distribution);
   i=j;
  }
 }else places.forEach((pot,i)=>award(['Overall · 1st','Overall · 2nd','Overall · 3rd'][i],pot,closed?ids(ranked[i]?.ids).sort():[]));
 for(const [i,label,start] of [[1,'Front 9',0],[2,'Back 9',9]]){
  let winners=[];
  if(closed&&indexes.length===18&&pots[i]){
   if(c.format==='nassau') {const m=nassauResult(c,scoring),r=start===0?m?.front:m?.back;if(m?.played===18&&r?.winner!=null)winners=[[m.rows[r.winner].player.id]];}
   else {const eligible=ranked.map(r=>({ids:r.ids,value:sideScore(r,c,start)})).filter(r=>r.value!=null);const best=(FORMAT_RULES[c.format]?.lowerWins?Math.min:Math.max)(...eligible.map(r=>r.value));winners=eligible.filter(r=>r.value===best).map(r=>ids(r.ids).sort());}
  }
  if(winners.length){const shares=splitPennies(pots[i],winners.map(()=>1));const members=winners.flat();const amounts=winners.flatMap((team,j)=>splitPennies(shares[j],team.map(()=>1)));award(label,pots[i],members,amounts);}
  else award(label,pots[i],[]);
 }
 if(twosFund){const hits=new Map();if(closed&&GROUP_FORMAT_RULES[c.format]?.mode!=='team-gross')for(const card of scoring.cards||[]){if(card.compId!==c.id||!entrants.includes(card.playerId)||card.mergedIntoCardId)continue;const count=indexes.filter(i=>+card.gross?.[i]===2).length;if(count)hits.set(card.playerId,(hits.get(card.playerId)||0)+count);}
  const members=[...hits.keys()].sort();award('2s Club',twosFund,members,members.map(id=>hits.get(id)));}
 for(const row of rows){row.balance=row.won-row.paidOut-row.fees+row.netPaid;}
 const sum=key=>rows.reduce((n,r)=>n+r[key],0);
 return {closed,rows,prizes,fund,twosFund,entryPence,costPence,prizeEntryPence,runningCosts:funds.cost,twoPence,paidIn:sum('paid'),paidOut:sum('paidOut'),refunded:sum('refunded'),netPaidIn:sum('netPaid'),due:sum('due'),won:sum('won'),unallocated:fund+twosFund-sum('won')};
}

// Recompute against current state before recording; stale or changed balances
// must be reviewed rather than silently marking an incorrect amount as paid.
export function recordCompetitionPayment(state,{compId,playerId,adminId,field,amount,at,id,allocation='prize',reason='',expectedRefunded},now=Date.now()){
 const c=state.comps.find(x=>x.id===compId),group=state.societies.find(s=>s.id===c?.societyId);
 if(!group||!(group.ownerId===adminId||group.admins?.includes(adminId))||!['paid','paidOut','refund'].includes(field)||!Number.isSafeInteger(amount)||amount<=0)return state;
 const ledger=standaloneLedger(c,state,now),row=ledger?.rows.find(r=>r.playerId===playerId);
 if(!row)return state;
 const current=c.competitionReceipts?.[playerId]||{};
 if(field==='refund'){
  if(!id||!['prize','cost','cash'].includes(allocation)||amount>row.refundable||row.refunded!==expectedRefunded||refundTransactions(current).some(r=>r.id===id))return state;
 }else if(amount!==(field==='paid'?row.due:row.won-row.paidOut))return state;
 const receipt=field==='refund'?{...current,refunds:[...refundTransactions(current),{id,amount,allocation,reason:String(reason).trim().slice(0,160),at,by:adminId}]}:{...current,[field]:receiptPence(current[field])+amount,[field+'At']:at};
 return {...state,comps:state.comps.map(x=>x.id===compId?{...x,competitionReceipts:{...x.competitionReceipts,[playerId]:receipt},updatedAt:at}:x),audit:[...(state.audit||[]),{id,societyId:c.societyId,compId,playerId,editedById:adminId,action:field==='refund'?'COMPETITION ENTRY REFUND':field==='paid'?'COMPETITION FEES RECEIVED':'COMPETITION PRIZES PAID',...(field==='refund'?{allocation,reason:String(reason).trim().slice(0,160)}:{}),amountPence:amount,at}]};
}
