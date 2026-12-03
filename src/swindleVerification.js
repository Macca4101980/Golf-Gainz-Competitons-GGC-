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

/** Replay each recorded week, comparing every intermediate season table with
 * an independent best-eight reference. Historical cash uses the workbook's
 * own contributions; projecting newer rules is a separate test. */
export function replaySwindleWorkbook(workbook){
 const memberIds=workbook.players.map(p=>p.playerId);
 const weeks=[...new Set(workbook.players.flatMap(p=>p.events.map(e=>e.competitionId)))].sort();
 const results=[],checkpoints=[],differences=[],running={blobs:0,blobFinesPence:0,subscriptionsPence:0,joiningPence:0,charityPence:0,celebrationPence:0};
 let standingsChecks=0,financeChecks=0;
 for(const [index,competitionId] of weeks.entries()){
  for(const p of workbook.players)for(const e of p.events)if(e.competitionId===competitionId)results.push({...e,playerId:p.playerId});
  // Reopen between events, as persisted results must not depend on object identity.
  const reopened=JSON.parse(JSON.stringify(results));
  const tables=swindleStandingsFromResults(reopened,memberIds,{bestCount:8,minAppearances:8});
  for(const category of ['front','back','overall'])for(const p of workbook.players){
   const values=p.events.filter(e=>e.competitionId<=competitionId&&typeof e[category]==='number').map(e=>e[category]);
   const expected=values.sort((a,b)=>b-a).slice(0,8).reduce((a,b)=>a+b,0);
   const actual=tables[category].find(row=>row.playerId===p.playerId);
   standingsChecks++;
   if(actual.total!==expected||actual.played!==values.length||actual.eligible!==(values.length>=8))differences.push({competitionId,playerId:p.playerId,category,expected,actual:actual.total});
   // Counting references must remain stable after serialization and must refer
   // only to events that existed at this checkpoint.
   if(actual.countingCompetitionIds.length>8||actual.countingCompetitionIds.some(id=>id>competitionId))differences.push({competitionId,playerId:p.playerId,category,field:'countingReferences'});
  }
  const finance=workbook.weekFinance?.find(w=>w.competitionId===competitionId);
  if(finance){
   const blobValues=workbook.players.map(p=>p.blobEntries?.[index]).filter(v=>typeof v==='number');
   const blobs=blobValues.reduce((n,v)=>n+v,0),players=blobValues.length;
   const expected={blobs,players,blobFinesPence:blobs*50,celebrationPence:blobs*50+finance.subscriptionsPence+finance.joiningPence+finance.charityPence};
   for(const [field,value] of Object.entries(expected)){financeChecks++;if(value!==finance[field])differences.push({competitionId,field,expected:value,workbook:finance[field]});}
   for(const field of Object.keys(running))running[field]+=finance[field];
  }
  checkpoints.push({competitionId,recordedResults:results.length,leaders:Object.fromEntries(Object.entries(tables).map(([key,rows])=>[key,rows.filter(row=>row.total===rows[0]?.total).map(row=>({playerId:row.playerId,total:row.total}))])),running:{...running}});
 }
 return {weeks:weeks.length,standingsChecks,financeChecks,differences,checkpoints,running};
}
