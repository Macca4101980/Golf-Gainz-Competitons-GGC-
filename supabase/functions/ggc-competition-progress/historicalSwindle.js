import {countingLimit} from './countingRules.js';
// Historical nine-hole totals are imported as results, never invented scorecards.
export const isHistoricalSwindle=league=>league?.historicalSwindle?.schemaVersion===1;
const number=v=>typeof v==='number'&&Number.isFinite(v);
export function historicalSwindleRows(c){return (c?.historicalSwindle?.rows||[]).map(r=>({...r,overall:number(r.front)&&number(r.back)?r.front+r.back:r.recordedOverall}));}
export function historicalSwindleTables(league,state){
 const competitions=(state.comps||[]).filter(c=>c.leagueId===league.id&&c.historicalSwindle&&!['cancelled','deleted'].includes(c.status)).sort((a,b)=>String(a.starts).localeCompare(String(b.starts)));
 const results=competitions.flatMap(c=>historicalSwindleRows(c).map(row=>({...row,competitionId:c.id,competitionName:c.name})));
 const configured=league.historicalSwindle?.bestCount||8;
 const best=league.oomSettings?.cancellationPolicy==='retain-one-discard'?countingLimit(configured,competitions.length,'retain-one-discard'):configured;
 const tables=Object.fromEntries(['front','back','overall'].map(category=>{
  const rows=(league.memberIds||[]).map(playerId=>{
   const scores=results.filter(r=>r.playerId===playerId&&number(r[category]));
   const counting=[...scores].sort((a,b)=>b[category]-a[category]||a.competitionId.localeCompare(b.competitionId)).slice(0,best);
   return {playerId,player:state.players.find(p=>p.id===playerId),memberIds:[playerId],results:scores,countingCompetitionIds:counting.map(r=>r.competitionId),total:counting.reduce((n,r)=>n+r[category],0),played:scores.length,eligible:scores.length>=8};
  }).filter(r=>r.player).sort((a,b)=>b.total-a.total||a.player.name.localeCompare(b.player.name));
  rows.forEach(row=>row.position=rows.findIndex(r=>r.total===row.total)+1);return [category,rows];
 }));
 return {tables,competitions,results,bestCount:best};
}
export function historicalSwindleMoney(league,state){
 const table=historicalSwindleTables(league,state);
 return {funds:league.historicalSwindle.funds,rows:(league.memberIds||[]).map(playerId=>({playerId,name:state.players.find(p=>p.id===playerId)?.name||'Golfer',winningsPence:table.results.filter(r=>r.playerId===playerId).reduce((n,r)=>n+(r.cashWonPence||0),0),blobCount:(league.historicalSwindle.golfers?.[playerId]?.blobEntries||[]).reduce((n,v)=>n+(v||0),0)})).sort((a,b)=>b.winningsPence-a.winningsPence||a.name.localeCompare(b.name))};
}
export function historicalSwindlePublicResult(row){return `${row.overall??'—'} pts · F ${row.front??'—'} / B ${row.back??'—'}`;}
export function swindleWeekLabel(c){const match=String(c?.name||'').match(/(?:Week|Round)\s+(\d+)/i);return match?`Week ${match[1]}`:c?.name||'Event';}

// Display-only reconstruction of one prize each: never changes imported money or scores.
export function historicalSwindlePrizeDisplay(c){
 if(Array.isArray(c.historicalSwindle?.awards)&&c.historicalSwindle.awards.length)return {awards:c.historicalSwindle.awards,pending:[]};
 const rows=historicalSwindleRows(c),taken=new Set(),awards=[],pending=[];
 for(const category of ['overall','front','back']){
  const eligible=rows.filter(row=>!taken.has(row.playerId)&&number(row[category]));
  if(!eligible.length)continue;
  const top=Math.max(...eligible.map(row=>row[category]));
  let tied=eligible.filter(row=>row[category]===top);
  const decision=c.swindleDecisions?.[category];
  if(tied.some(row=>row.playerId===decision))tied=tied.filter(row=>row.playerId===decision);
  // Recorded prize payments may identify a countback winner when hole scores are absent.
  if(tied.length>1){
   const paid=tied.filter(row=>row.cashWonPence>0);
   if(paid.length===1)tied=paid;
   else if(category==='overall'&&paid.length>1){
    const max=Math.max(...paid.map(row=>row.cashWonPence)),largest=paid.filter(row=>row.cashWonPence===max);
    if(largest.length===1)tied=largest;
   }
  }
  if(tied.length!==1){pending.push(category);break;}
  const winner=tied[0];taken.add(winner.playerId);awards.push({playerId:winner.playerId,category});
 }
 return {awards,pending};
}
