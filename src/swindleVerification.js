import {swindleStandingsFromResults} from './swindle.js';
// Workbook adapter accepts extracted values, never VBA/macros or formula execution.
// Raw scores are authoritative; cached Excel totals are verification targets.
export function verifySwindleWorkbook(workbook){
 const results=workbook.players.flatMap(p=>p.events.map(event=>({...event,playerId:p.playerId}))),tables=swindleStandingsFromResults(results,workbook.players.map(p=>p.playerId),{bestCount:8}),differences=[],checked={weekly:0,season:0,blobs:0};
 for(const p of workbook.players){
  for(const event of p.events){if(Number.isFinite(event.front)&&Number.isFinite(event.back)){
   checked.weekly++;if(event.front+event.back!==event.overall)differences.push({playerId:p.playerId,competitionId:event.competitionId,field:'weeklyOverall',expected:event.front+event.back,workbook:event.overall});
  }else differences.push({playerId:p.playerId,competitionId:event.competitionId,field:'missingNine',expected:'both nines',workbook:event});}
  for(const category of ['front','back','overall']){
   const sum=p.events.reduce((n,event)=>n+(Number.isFinite(event[category])?event[category]:0),0),best=tables[category].find(r=>r.playerId===p.playerId).total;
   for(const [field,expected] of [[category+'Total',sum],[category+'Best8',best]]){
    const cached=p.cached[field];if(typeof cached==='number'){checked.season++;if(expected!==cached)differences.push({playerId:p.playerId,field,expected,workbook:cached});}
    else differences.push({playerId:p.playerId,field,expected,workbook:cached});
   }
  }
  const blobs=(p.blobEntries||p.events.map(e=>e.blobs)).reduce((n,v)=>n+(v||0),0);checked.blobs++;
  if(blobs!==p.cached.blobTotal)differences.push({playerId:p.playerId,field:'blobTotal',expected:blobs,workbook:p.cached.blobTotal});
 }
 return {checked,differences,tables};
}
