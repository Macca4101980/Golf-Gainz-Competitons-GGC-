import {competitionEntryPence,runningCostPence} from './competitionFees.js';
import {eclecticPots,eclecticMoneySettings,splitPennies} from './eclecticMoneySettings.js';
import {scoreCard} from './scoring.js';
import {activeEclecticDay,scoringWindowError} from './roundSchedule.js';
import {prepareEclecticDay} from './eclectic.js';
import {publicVisibility} from './resultVisibility.js';

export const paidEclectic = c => c?.format==='eclectic' && Number.isInteger(c.dailyEntryPence) && c.dailyEntryPence>0;
// Standalone competition accounts are never part of league reconciliation.
export const paidEclecticCompetitionsForGroup = (state,groupId) => (state.comps||[]).filter(c=>
 !!groupId && c.societyId===groupId && !c.leagueId && paidEclectic(c) && !['draft','cancelled','deleted'].includes(c.status)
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
 for(const card of state.cards||[]){
  if(card.compId!==c.id)continue;
  const days=c.roundSchedule.filter(d=>card.eclecticStarts?.includes(d.id));
  if(!days.length)continue;
  const playerId=card.playerId;
  const name=state.players.find(p=>p.id===playerId)?.name||'Golfer';
  const receipt=c.dailyReceipts?.[playerId];
  const entryPence=competitionEntryPence(c),fees=days.length*entryPence;
  const paid=days.filter(d=>receipt?.days?.includes(d.id)).length*entryPence;
  const row={playerId,name,days,fees,paid,due:fees-paid,entryPence,costPence:days.length*runningCostPence(c),won:0,prizes:[],scores:[],scoreHoles:[]};
  if(closed && card.eclecticRounds?.length){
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
  row.paidOut=Math.min(row.won,c.dailyReceipts?.[row.playerId]?.paidOut||0);
  row.balance=row.won-row.paidOut-row.due;
 }
 return {closed,starts,fund:starts*c.dailyEntryPence,runningCosts:starts*runningCostPence(c),prizes,rows};
}
