import {scoreCard} from './scoring.js';
import {activeEclecticDay,scoringWindowError} from './roundSchedule.js';
import {prepareEclecticDay} from './eclectic.js';
import {publicVisibility} from './resultVisibility.js';

export const paidEclectic = c => c?.format==='eclectic' && c.dailyEntryPence===300;
export const pounds = pence => '£'+(pence/100).toFixed(2);

export function startPaidDay(card,c,now=Date.now()) {
 const day=activeEclecticDay(c,now);
 if(!paidEclectic(c)||!day||scoringWindowError(c,now))throw Error('No paid round is open.');
 const prepared=prepareEclecticDay(card,c,now);
 const starts=prepared.eclecticStarts||[];
 if(starts.includes(day.id))return prepared;
 return {...prepared,eclecticStarts:[...starts,day.id],updatedAt:new Date(now).toISOString()};
}

const categories=[['Front 9',0,9],['Back 9',9,18],['Overall',0,18]];
export function eclecticLedger(c,state,now=Date.now()) {
 if(!paidEclectic(c))return null;
 const closed=(c.status==='completed'||(['scheduled','live'].includes(c.status)&&now>=Date.parse(c.ends)))
   && !publicVisibility(c,now).provisional;
 const rows=[];
 for(const card of state.cards||[]){
  if(card.compId!==c.id)continue;
  const days=c.roundSchedule.filter(d=>card.eclecticStarts?.includes(d.id));
  if(!days.length)continue;
  const playerId=card.playerId;
  const name=state.players.find(p=>p.id===playerId)?.name||'Golfer';
  const receipt=c.dailyReceipts?.[playerId];
  const fees=days.length*300;
  const paid=days.filter(d=>receipt?.days?.includes(d.id)).length*300;
  const row={playerId,name,days,fees,paid,due:fees-paid,won:0,prizes:[],scores:[]};
  if(closed && card.eclecticRounds?.length){
   const result=scoreCard(card,c,state);
   row.scores=categories.map(([,from,to])=>{
    const holes=result.holes.slice(from,to);
    if(holes.length!==to-from||holes.some(h=>!h.gross))return null;
    return holes.reduce((sum,h)=>sum+(c.eclecticScoring==='gross'?h.gross:h.net),0);
   });
  }
  rows.push(row);
 }
 const starts=rows.reduce((n,r)=>n+r.days.length,0);
 const pot=starts*100;
 const prizes=categories.map(([label],index)=>{
  const eligible=rows.filter(r=>Number.isFinite(r.scores[index]));
  const best=Math.min(...eligible.map(r=>r.scores[index]));
  const winners=eligible.filter(r=>r.scores[index]===best).sort((a,b)=>a.playerId<b.playerId?-1:1);
  // Split ties in pennies. Stable player ID order assigns any odd pennies once.
  const awards=winners.map((row,i)=>{
   const amount=Math.floor(pot/winners.length)+(i<pot%winners.length?1:0);
   row.won+=amount;
   row.prizes.push({label,amount});
   return {name:row.name,amount};
  });
  return {label,pot,awards};
 });
 for(const row of rows){
  row.paidOut=Math.min(row.won,c.dailyReceipts?.[row.playerId]?.paidOut||0);
  row.balance=row.won-row.paidOut-row.due;
 }
 return {closed,starts,fund:starts*300,prizes,rows};
}
