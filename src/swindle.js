import {countingLimit} from './countingRules.js';
import {swindleFinancialRules} from './swindleFinancialRules.js';
import {scoreCard,playingHandicap,competitionHandicapIndex} from './scoring.js';
import {competitionCourse} from './competitionCourse.js';
import {publicVisibility} from './resultVisibility.js';
import {isSwindle,swindleRules,assertSwindleField} from './swindleRules.js';

const closed=c=>['complete','completed'].includes(c.status);
const order=(a,b)=>(Date.parse(a.starts)||0)-(Date.parse(b.starts)||0)||String(a.id).localeCompare(String(b.id));
const sum=a=>a.reduce((n,v)=>n+v,0);
const split=(pence,ids)=>[...ids].sort().map((playerId,i)=>({playerId,amountPence:Math.floor(pence/ids.length)+(i<pence%ids.length?1:0)}));
export function swindleCompetitions(league,state){return (state.comps||[]).filter(c=>c.leagueId===league.id&&!['deleted','cancelled'].includes(c.status)).sort(order)}
export function swindleStarted(c,state){return (state.cards||[]).some(card=>card.compId===c.id&&!card.deleted&&!card.mergedIntoCardId&&(card.gross||[]).some(v=>v!==''&&v!=null))}
function canonicalCards(c,state){
 const map=new Map(),ids=new Set(c.swindlePlayerIds||c.entries||[]);
 for(const card of state.cards||[]){
  if(card.compId!==c.id||card.deleted||card.mergedIntoCardId||!ids.has(card.playerId))continue;
  const previous=map.get(card.playerId);
  const rank=x=>[Number(!!x.submitted),(x.gross||[]).filter(v=>v!==''&&v!=null).length,Date.parse(x.updatedAt||x.submittedAt)||0,String(x.id)];
  const compare=(a,b)=>{const x=rank(a),y=rank(b);for(let i=0;i<x.length;i++)if(x[i]!==y[i])return x[i]>y[i]?1:-1;return 0};
  if(!previous||compare(card,previous)>0)map.set(card.playerId,card);
 }
 return [...map.values()];
}
export function swindleBaseHandicap(league,c,state,id){
 const {tee,par}=competitionCourse(c,state),r=swindleRules(league);
 const hi=r.lockStartingHandicaps===false?competitionHandicapIndex({...c,handicapSnapshot:null},state,id):(c.handicapSnapshot?.[id]??league.startingHandicaps?.[id]??competitionHandicapIndex(c,state,id));
 return playingHandicap(hi,tee,par,r.allowance);
}
function compareRows(a,b,category,lowest=false){
 const points=row=>category==='overall'?row.holePoints:row.holePoints?.slice(category==='front'?0:9,category==='front'?9:18);
 const av=a[category],bv=b[category],direction=lowest?1:-1;
 if(av!==bv)return direction*(av-bv);
 const aa=points(a)||[],bb=points(b)||[];
 for(const n of (category==='overall'?[9,6,3,1]:[6,3,1])){
  const d=sum(aa.slice(-n))-sum(bb.slice(-n));if(d)return direction*d;
 }
 return 0;
}
function winners(rows,category,r,decision,lowest=false){
 const sorted=[...rows].sort((a,b)=>r.tiePolicy==='countback'?compareRows(a,b,category,lowest):(lowest?1:-1)*(a[category]-b[category]));
 if(!sorted.length)return {ids:[],unresolved:false};
 const ties=sorted.filter(row=>r.tiePolicy==='countback'?compareRows(row,sorted[0],category,lowest)===0:row[category]===sorted[0][category]);
 if(r.tiePolicy==='countback'&&ties.length>1){
  if(ties.some(row=>row.playerId===decision))return {ids:[decision],unresolved:false};
  return {ids:[],unresolved:true,candidates:ties.map(row=>row.playerId),category:lowest?'lowest':category};
 }
 return {ids:ties.map(row=>row.playerId),unresolved:false};
}
// Can also verify historical front/back totals without manufacturing hole scores.
export function swindleDailyAwards(rows,rules,potPence,decisions={}){
 const r={...swindleRules(null),...rules},awards=[],pending=[],taken=new Set();
 const categories=['overall',...(r.ninePriority==='front'?['front','back']:['back','front'])];
 // Largest prize first; configured nine priority breaks equal-value categories.
 if(r.prizePriority!=='overall-first')categories.sort((a,b)=>r[`${b}Percent`]-r[`${a}Percent`]);
 const budgets={overall:Math.floor(potPence*r.overallPercent/100),front:Math.floor(potPence*r.frontPercent/100)};
 budgets.back=potPence-budgets.overall-budgets.front;
 for(const category of categories){
  if(!r[category+'Percent'])continue;
  const field=r.prizeOverlap==='pass-down'?rows.filter(row=>!taken.has(row.playerId)):rows;
  const selected=winners(field,category,r,decisions[category]);
  if(selected.unresolved){pending.push(selected);break;}
  const ids=selected.ids.filter(id=>r.prizeOverlap==='allow'||!taken.has(id));
  const budget=budgets[category];
  if(ids.length){for(const share of split(budget,ids))awards.push({...share,category});ids.forEach(id=>taken.add(id));}
 }
 const lowest=r.lowestIncrease>0?winners(rows,'overall',r,decisions.lowest,true):{ids:[],unresolved:false};
 if(lowest.unresolved)pending.push(lowest);
 return {awards:pending.length?[]:awards,pending,lowestIds:lowest.ids,unawardedPence:pending.length?potPence:potPence-sum(awards.map(a=>a.amountPence))};
}
export function rollupCutAwards(rows,rules,decisions={}){
 if(rules.cutBasis!=='category-winners')return null;
 const awards=[],pending=[];
 for(const category of ['overall','front','back']){
  const cut=category==='overall'?Math.max(rules.winnerCut||0,rules.clearWinnerCut||0):rules[category+'Cut']??rules.nineCut;
  if(!cut)continue;
  const result=winners(rows,category,rules,decisions['handicap-'+category]);
  if(result.unresolved)pending.push({...result,category:'handicap-'+category});
  else for(const playerId of result.ids)awards.push({playerId,category});
 }
 return {awards,pending};
}
export function swindleAdjustments(rows,awards,lowestIds,rules){
 const r={...swindleRules(null),...rules};
 return rows.map(row=>{
  const won=awards.filter(a=>a.playerId===row.playerId);
  if(won.length){
   const margin=row.overall-Math.max(...rows.filter(other=>other.playerId!==row.playerId).map(other=>other.overall));
   const cuts=won.map(prize=>prize.category==='overall'?(r.clearWinnerCut>0&&margin>=r.clearMargin?r.clearWinnerCut:r.winnerCut):(r[prize.category+'Cut']??r.nineCut));
   const cut=r.cutOverlap==='add'?sum(cuts):Math.max(...cuts);
   return {playerId:row.playerId,adjustment:-cut,reason:won.map(p=>p.category).join(' / ')+(r.cutBasis==='category-winners'?' result':' prize'),category:won[0].category};
  }
  const lowest=lowestIds.includes(row.playerId)?r.lowestIncrease:0,low=row.overall<=r.lowScore?r.lowIncrease:0;
  return {playerId:row.playerId,adjustment:r.recoveryOverlap==='add'?lowest+low:Math.max(lowest,low),reason:lowest?'Lowest score':low?`${r.lowScore} points or fewer`:'No adjustment'};
 });
}
export function swindleHistory(league,state,now=Date.now()){
 const r=swindleRules(league),offsets={},events=[];
 let blocked=false;
 for(const c of swindleCompetitions(league,state)){
  const guests=new Set(c.swindleGuestIds||[]),before={...offsets},cards=canonicalCards(c,state);
  const rows=cards.flatMap(card=>{
   if(!card.submitted)return [];
   const ph=card.playingHandicap??swindleBaseHandicap(league,c,state,card.playerId)+(before[card.playerId]||0)-(guests.has(card.playerId)?r.guestDeduction:0);
   const scored=scoreCard({...card,playingHandicap:ph},{...c,swindleResolved:true},state);
   if(scored.complete!==18||scored.holes.length!==18||c.holesMode==='front9'||c.holesMode==='back9')return [];
   const holePoints=scored.holes.map(h=>h.points);
   return [{playerId:card.playerId,player:scored.player,guest:guests.has(card.playerId),playingHandicap:ph,holePoints,front:sum(holePoints.slice(0,9)),back:sum(holePoints.slice(9)),overall:sum(holePoints),blobs:scored.holes.filter((h,i)=>h.entered&&h.points===0&&![...(card.generatedNoReturnHoles||[]),...(card.autoNoReturnHoles||[])].includes(i)).length}];
  });
  const attendance=c.swindlePlayerIds||rows.map(row=>row.playerId);
  let fieldValid=true;try{assertSwindleField(league,attendance,[...guests]);}catch{fieldValid=false}
  const ready=closed(c)&&!publicVisibility(c,now).provisional&&fieldValid;
  const moneyRules=swindleFinancialRules(league,c);
  const potPence=attendance.length*(Math.max(0,moneyRules.entryPence-moneyRules.seasonPence-moneyRules.holeInOnePence-(moneyRules.runningCostPence||0)));
  const result=ready?swindleDailyAwards(rows,{...r,...moneyRules},potPence,c.swindleDecisions):{awards:[],pending:[],lowestIds:[],unawardedPence:potPence};
  const cutResult=ready?rollupCutAwards(rows,r,c.swindleDecisions):null;
  if(cutResult)result.pending.push(...cutResult.pending);
  const missingCards=attendance.filter(id=>!rows.some(row=>row.playerId===id));
  const active=ready&&!blocked&&!missingCards.length&&!result.pending.length;
  const adjustments=active?swindleAdjustments(rows,cutResult?.awards||result.awards,result.lowestIds,r):[];
  // Guests receive a fresh course handicap less three each visit, without carryover.
  for(const a of adjustments)if(!guests.has(a.playerId))offsets[a.playerId]=(offsets[a.playerId]||0)+a.adjustment;
  events.push({competition:c,moneyRules,rows,attendance,before,after:{...offsets},potPence,...result,awards:active?result.awards:[],adjustments,active,fieldValid,missingCards,waitingForPrevious:ready&&blocked});
  if(!ready||missingCards.length||result.pending.length)blocked=true;
 }
 return {events,offsets,rules:r};
}
const historyCache=new WeakMap();
export function swindleCardHandicap(c,state,id){
 if(c.swindleResolved)return null;
 const league=(state.leagues||[]).find(l=>l.id===c.leagueId&&isSwindle(l));
 if(!league)return null;
 let cached=historyCache.get(state);const bucket=Math.floor(Date.now()/1000);
 if(!cached||cached.bucket!==bucket){cached={bucket,values:new Map()};historyCache.set(state,cached)}
 let history=cached.values.get(league);if(!history){history=swindleHistory(league,state);cached.values.set(league,history)}
 const event=history.events.find(e=>e.competition.id===c.id),guest=(c.swindleGuestIds||[]).includes(id);
 return swindleBaseHandicap(league,c,state,id)+(guest?-history.rules.guestDeduction:(event?.before[id]||0));
}
export function swindleStandingsFromResults(results,memberIds,rules){
 const r={...swindleRules(null),...rules};
 return Object.fromEntries(['front','back','overall'].map(category=>{
  const rows=[...new Set(memberIds)].map(playerId=>{
   const played=results.filter(row=>row.playerId===playerId&&!row.guest&&Number.isFinite(row[category]));
   const counting=[...played].sort((a,b)=>b[category]-a[category]||String(a.competitionId).localeCompare(String(b.competitionId))).slice(0,r.bestCount);
   return {playerId,played:played.length,total:sum(counting.map(row=>row[category])),eligible:played.length>=r.minAppearances,countingCompetitionIds:counting.map(row=>row.competitionId),results:played};
  }).sort((a,b)=>b.total-a.total||a.playerId.localeCompare(b.playerId));
  rows.forEach(row=>{row.position=rows.findIndex(other=>other.total===row.total)+1});
  return [category,rows];
 }));
}
export function swindleStandings(league,state,now=Date.now()){
 const history=swindleHistory(league,state,now);
 const excluded=new Set(league.oomSettings?.excludedCompIds||[]);
 if(league.oomSettings?.cancellationPolicy==='retain-one-discard')history.rules={...history.rules,bestCount:countingLimit(history.rules.bestCount,swindleCompetitions(league,state).filter(c=>!excluded.has(c.id)).length,'retain-one-discard')};
 const results=history.events.filter(e=>e.active&&!excluded.has(e.competition.id)).flatMap(e=>e.rows.map(row=>({...row,competitionId:e.competition.id})));
 const tables=swindleStandingsFromResults(results,(league.memberIds||[]).filter(id=>!league.swindleGuestIds?.includes(id)),history.rules);
 for(const rows of Object.values(tables))for(const row of rows)if((league.swindleCelebrationExemptIds||[]).includes(row.playerId)){row.eligible=true;row.attendanceExemption=true;}
 return {...history,tables};
}
export function swindleDraw(league,c,state,ids,guests=[],random=Math.random){
 assertSwindleField(league,ids,guests);
 if(swindleStarted(c,state))throw Error('The draw and attendance are locked after scoring starts.');
 const players=[...ids];for(let i=players.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[players[i],players[j]]=[players[j],players[i]];}
 // Balanced threes/fours avoid leaving a lone golfer in the final group.
 const count=Math.ceil(players.length/4),groups=[];let start=0;
 for(let i=0;i<count;i++){const size=Math.floor(players.length/count)+(i<players.length%count?1:0),playerIds=players.slice(start,start+size);groups.push({id:`swindle-${c.id}-${i+1}`,playerIds,captainId:playerIds[0],teeTime:''});start+=size;}
 return {...c,swindlePlayerIds:[...ids],swindleGuestIds:[...guests],swindleDraw:groups,swindleMoneyRules:swindleFinancialRules(league,c),swindleDrawRevision:crypto.randomUUID(),roundGroups:groups.map(g=>({id:g.id,playerIds:[...g.playerIds],planned:true})),entries:[...ids],updatedAt:new Date().toISOString()};
}
export function swindleMoneyLedger(league,state,now=Date.now()){
 const history=swindleHistory(league,state,now),r=history.rules,visits=new Set(),charges=[],prizes=[];
 const funds={runningCostPence:0,seasonPence:0,holeInOnePence:0,joiningPence:0,charityPence:0,blobPence:0};
 for(const event of history.events.filter(e=>e.active)){
  const c=event.competition,fees=event.moneyRules;
  for(const id of event.attendance){
   const first=!visits.has(id);visits.add(id);const blobs=event.rows.find(row=>row.playerId===id)?.blobs||0;
   charges.push({key:`${c.id}:${id}`,competitionId:c.id,playerId:id,first,blobs,amountPence:(first?fees.firstEntryPence:fees.entryPence)+blobs*fees.blobPence});
   for(const key of ['seasonPence','holeInOnePence','runningCostPence'])funds[key]+=fees[key];
   if(first)for(const key of ['joiningPence','charityPence'])funds[key]+=fees[key];
   funds.blobPence+=blobs*fees.blobPence;
  }
  prizes.push(...event.awards.map(a=>({...a,competitionId:c.id})));
 }
 const transactions=Object.values(league.swindleTransactionsById||{}).filter(t=>!t.voided),receivedPence=sum(transactions.filter(t=>t.type==='receipt').map(t=>t.amountPence)),paidPence=sum(transactions.filter(t=>t.type==='payment').map(t=>t.amountPence)),expensesPence=sum(transactions.filter(t=>t.type==='expense').map(t=>t.amountPence));
 const balances=[...new Set([...charges.map(c=>c.playerId),...transactions.map(t=>t.playerId).filter(Boolean)])].map(playerId=>{
  const duePence=sum(charges.filter(c=>c.playerId===playerId).map(c=>c.amountPence)),earnedPence=sum(prizes.filter(p=>p.playerId===playerId).map(p=>p.amountPence))+sum(transactions.filter(t=>t.playerId===playerId&&t.type==='prize-adjustment').map(t=>t.amountPence));
  const receipts=sum(transactions.filter(t=>t.playerId===playerId&&t.type==='receipt').map(t=>t.amountPence)),paid=sum(transactions.filter(t=>t.playerId===playerId&&t.type==='payment').map(t=>t.amountPence));
  return {playerId,duePence,earnedPence,receivedPence:receipts,paidPence:paid,outstandingPence:Math.max(0,duePence-receipts),owedPence:Math.max(0,earnedPence-paid),overpaidPence:Math.max(0,paid-earnedPence)};
 });
 return {...history,charges,prizes,funds,transactions,balances,receivedPence,paidPence,expensesPence,bankPence:receivedPence-paidPence-expensesPence};
}
export function swindleTransaction({id,type,playerId,amountPence,description,recordedBy,at=new Date().toISOString(),fund='general'}){
 if(!id||!['receipt','payment','expense'].includes(type)||!Number.isSafeInteger(amountPence)||amountPence<=0||!description?.trim()||!recordedBy||(['receipt','payment'].includes(type)&&!playerId)||!['general','season','hole-in-one','joining','charity','blobs'].includes(fund))throw Error('Choose a valid transaction, golfer, fund, positive amount and description.');
 return {id,type,playerId:playerId||null,amountPence,description:description.trim(),recordedBy,at,fund};
}
export function swindleStartError(c,state,ids){
 const league=(state.leagues||[]).find(l=>l.id===c.leagueId&&isSwindle(l));if(!league)return null;
 if(c.format!=='stableford'||['front9','back9'].includes(c.holesMode))return 'Roll-up events require 18-hole Individual Stableford.';
 if(!c.swindleDraw?.length)return 'Ask the organiser to confirm attendance and draw playing groups before starting.';
 if(!c.swindleDraw.some(g=>g.playerIds.length===ids.length&&ids.every(id=>g.playerIds.includes(id))))return 'Use the playing group drawn by the organiser.';
 const events=swindleHistory(league,state).events,index=events.findIndex(e=>e.competition.id===c.id);
 if(events.slice(0,index).some(e=>!e.active))return 'An earlier Roll-up event is awaiting final cards or a tie decision. Confirm it before starting with the next handicap.';
 return null;
}
// Adapter for the existing private My Money screen.
export function swindlePlayerMoneySummary(league,state,playerId,now=Date.now()){
 const ledger=swindleMoneyLedger(league,state,now),row=ledger.balances.find(r=>r.playerId===playerId);
 let paid=row?.paidPence||0;
 const prizes=ledger.prizes.filter(p=>p.playerId===playerId).map(p=>{const allocated=Math.min(p.amountPence,paid);paid-=allocated;return {...p,key:`${p.competitionId}:${p.category}:${playerId}`,reason:`${state.comps.find(c=>c.id===p.competitionId)?.name} ${p.category}`,displayPaidPence:allocated,owedPence:p.amountPence-allocated}});
 return {league,entryPaid:!!row&&row.outstandingPence===0,entryDuePence:row?.outstandingPence||0,earnedPence:row?.earnedPence||0,paidPence:row?.paidPence||0,owedPence:row?.owedPence||0,prizes,history:ledger.transactions.filter(t=>t.playerId===playerId)};
}

export function swindleDrawEmail(c,group,state){
 const players=(group.playerIds||[]).map(id=>state.players.find(p=>p.id===id));
 const names=players.map((p,i)=>`${i+1}. ${p?.name||'Golfer'}`).join('\n');
 const recipients=players.map(p=>p?.email).filter(email=>email&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email));
 return `mailto:${recipients.map(encodeURIComponent).join(',')}?subject=${encodeURIComponent(c.name+' · Playing group')}&body=${encodeURIComponent(c.name+'\n'+names+(group.teeTime?'\nTee time: '+group.teeTime:''))}`;
}
