import {checkEntryDays} from './eclecticEntrySchedule.js';
import {mergeRoundSchedules} from './scheduleMerge.js';
import {groupStageKnockoutPreview,knockoutRoundLabel} from './matchplayTournament.js';
import {validateRoundSchedule,fixtureScheduleKey} from './roundSchedule.js';

export function eventScheduleRows(record,state) {
 if(record.format==='eclectic')return record.roundSchedule||[];
 if(record.teamEvent)return record.teamEvent.sessions.map((s,i)=>{
  const fixture=record.teamEvent.fixtures.find(f=>f.sessionId===s.id),c=state.comps.find(c=>c.id===fixture?.competitionId);
  return {id:s.id,name:s.name,starts:s.starts||c?.starts||'',ends:s.ends||c?.ends||''};
 });
 if(record.matchplay){
  const fixtures=record.matchplay.type==='group-stage'?[...record.matchplay.fixtures,...groupStageKnockoutPreview(record.matchplay).fixtures]:record.matchplay.fixtures;
  const keys=[...new Set(fixtures.map(fixtureScheduleKey))];
  return keys.map((key,i)=>{
   const saved=record.matchplay.roundSchedule?.find(r=>r.id===key);if(saved)return saved;
   const f=fixtures.find(f=>fixtureScheduleKey(f)===key),c=state.comps.find(c=>c.matchplaySeriesId===record.id&&c.matchplayFixtureId===f.id);
   return {id:key,name:f.stage==='knockout'?knockoutRoundLabel(record.matchplay.type==='group-stage'?groupStageKnockoutPreview(record.matchplay):record.matchplay,f.round):`${f.stage==='group'?'Group stage · ':''}Round ${f.round}`,starts:c?.starts||f.activatedAt||'',ends:c?.ends||f.expiresAt||''};
  });
 }
 const comps=state.comps.filter(c=>c.leagueId===record.id&&!['cancelled','deleted'].includes(c.status));
 if(comps.length)return comps.sort((a,b)=>(Date.parse(a.starts)||0)-(Date.parse(b.starts)||0)).map(c=>({id:c.id,name:c.name,starts:c.starts,ends:c.ends}));
 return record.format?[{id:record.id,name:record.name,starts:record.starts,ends:record.ends}]:[];
}
export function saveEventSchedule(state,recordId,rows,actorId,{expected,now=new Date()}={}) {
 const record=state.leagues.find(r=>r.id===recordId)||state.comps.find(c=>c.id===recordId);
 if(!record)throw Error('Event not found.');
 const group=state.societies.find(s=>s.id===record.societyId);
 if(!actorId||!(group?.ownerId===actorId||group?.admins?.includes(actorId)))throw Error('Only group organisers can edit the schedule.');
 const current=eventScheduleRows(record,state);
 if(expected&&JSON.stringify(current)!==JSON.stringify(expected)){
  const result=mergeRoundSchedules(expected,rows,current,{eclectic:record.format==='eclectic'});
  if(result.conflicts.length)throw Error('The schedule changed in another session. Reopen it before editing.');
  rows=result.merged;
 }
 if(rows.length!==current.length||rows.some((r,i)=>r.id!==current[i].id))throw Error('Keep the existing round IDs and order.');
 const validated=validateRoundSchedule(rows,{nonOverlapping:record.format==='eclectic'}),at=now.toISOString();
 let nextRecord={...record,updatedAt:at},edits=new Map();
 if(record.format==='eclectic'){
  if(record.dailyEntryPence)checkEntryDays(validated,current,+now);
  nextRecord={...nextRecord,roundSchedule:validated,starts:validated[0].starts,ends:validated.at(-1).ends};
 }else if(record.teamEvent){
  const sessions=record.teamEvent.sessions.map(session=>({...session,...validated.find(r=>r.id===session.id)}));
  nextRecord={...nextRecord,teamEvent:{...record.teamEvent,sessions}};
  for(const f of record.teamEvent.fixtures){const row=validated.find(r=>r.id===f.sessionId);if(row)edits.set(f.competitionId,{starts:row.starts,ends:row.ends});}
 }else if(record.matchplay){
  const fixtures=record.matchplay.fixtures.map(f=>{const r=validated.find(r=>r.id===fixtureScheduleKey(f));return r?{...f,activatedAt:r.starts,expiresAt:r.ends}:f});
  nextRecord={...nextRecord,matchplay:{...record.matchplay,roundSchedule:validated,fixtures}};
  for(const c of state.comps){
   const f=fixtures.find(f=>f.id===c.matchplayFixtureId);
   const child=state.leagues.find(l=>l.id===c.teamEventId&&l.interClubSeriesId===record.id);
   const parentFixture=child?fixtures.find(f=>f.id===child.interClubFixtureId):null;
   const r=f&&c.matchplaySeriesId===record.id?validated.find(r=>r.id===fixtureScheduleKey(f)):parentFixture?validated.find(r=>r.id===fixtureScheduleKey(parentFixture)):null;
   if(r)edits.set(c.id,{starts:r.starts,ends:r.ends});
  }
 }else for(const r of validated)edits.set(r.id,{name:r.name,starts:r.starts,ends:r.ends});
 const comps=state.comps.map(c=>c.id===record.id?{...nextRecord,...(edits.get(c.id)||{})}:edits.has(c.id)&&Object.entries(edits.get(c.id)).some(([key,value])=>c[key]!==value)?{...c,...edits.get(c.id),updatedAt:at}:c);
 return {...state,comps,leagues:state.leagues.map(l=>{if(l.id===record.id)return nextRecord;if(l.interClubSeriesId===record.id&&l.teamEvent){const f=record.matchplay.fixtures.find(f=>f.id===l.interClubFixtureId),r=f&&validated.find(r=>r.id===fixtureScheduleKey(f));if(r)return {...l,teamEvent:{...l.teamEvent,sessions:l.teamEvent.sessions.map(s=>({...s,starts:r.starts,ends:r.ends}))},updatedAt:at};}return l;}),audit:[...(state.audit||[]),{id:crypto.randomUUID(),societyId:record.societyId,action:'EDIT ROUND SCHEDULE',editedById:actorId,at,before:current,after:validated}]};
}
