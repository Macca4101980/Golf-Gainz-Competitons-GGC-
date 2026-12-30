import {activeEclecticDay} from './roundSchedule.js';
import {recordsEqual} from './editProtection.js';
import {mergeScorecardConflict} from './scorecardConflict.js';
import {mergeRoundGroups} from './recordSaveCoordinator.js';

// Only score-bearing records, never receipts, competition settings or membership.
export function buildScoreRecoveryJournal(baseline,local){
 const patches=[];
 const cards=new Map((baseline.cards||[]).map(c=>[String(c.id),c]));
 const comps=new Map((baseline.comps||[]).map(c=>[String(c.id),c]));
 for(const c of local.cards||[]){
  const before=cards.get(String(c.id));
  if(!before||!recordsEqual(before,c))patches.push({kind:'cards',id:String(c.id),before:before||null,local:c});
 }
 for(const c of local.comps||[]){
  const before=comps.get(String(c.id));
  if(before&&!recordsEqual(before.roundGroups||[],c.roundGroups||[]))patches.push({kind:'comps',id:String(c.id),before:before.roundGroups||[],local:c.roundGroups||[]});
 }
 return {version:1,patches};
}
export function recoverScoreJournal(cloud,local,journal,store){
 if(journal?.version!==1||!Array.isArray(journal.patches))return null;
 const next={...cloud,cards:[...(cloud.cards||[])],comps:[...(cloud.comps||[])]};
 const markers=new Map((local.syncBlockedRecords||[]).map(r=>[r.kind+':'+r.id,r]));
 const hold=(p,fields)=>markers.set(p.kind+':'+p.id,{kind:p.kind,id:p.id,conflicts:fields.map(f=>p.id+'/'+f)});
 for(const p of journal.patches){
  if(!['cards','comps'].includes(p.kind)||!p.id)continue;
  const rows=next[p.kind],idx=rows.findIndex(r=>String(r.id)===p.id),remote=rows[idx];
  if(p.kind==='cards'){
   if(!p.local||String(p.local.id)!==p.id)continue;
   const comp=(cloud.comps||[]).find(c=>c.id===p.local.compId);
   if(comp?.dailyEntryPence&&(!remote||activeEclecticDay(comp)?.id!==p.local.eclecticDayId||!recordsEqual(remote.eclecticStarts,p.local.eclecticStarts)||!recordsEqual(remote.eclecticRounds,p.local.eclecticRounds)||remote.eclecticDayId!==p.local.eclecticDayId)){
    // Never replay a paid start, completed day or receipt from local data.
    continue;
   }
   if(idx<0){if(!p.before&&!store.hasBaseline('cards',p.id)){rows.push(structuredClone(p.local));if(rows.some(r=>r.id!==p.id&&r.playerId===p.local.playerId&&r.compId===p.local.compId))hold(p,['duplicate scorecard']);}continue;}
   if(recordsEqual(remote,p.local)){markers.delete(p.kind+':'+p.id);continue;}
   if(!p.before){hold(p,['new record already exists']);rows[idx]=structuredClone(p.local);continue;}
   const {merged,conflicts}=mergeScorecardConflict({baseline:p.before,local:p.local,remote});
   if(conflicts.length||markers.has(p.kind+':'+p.id)){if(conflicts.length)hold(p,conflicts);rows[idx]=structuredClone(p.local);}
   else rows[idx]=merged;
  }else if(idx>=0&&Array.isArray(p.before)&&Array.isArray(p.local)){
   if(recordsEqual(remote.roundGroups||[],p.local)){markers.delete(p.kind+':'+p.id);continue;}
   const {merged,conflicts}=mergeRoundGroups(p.before,p.local,remote.roundGroups||[]);
   if(conflicts.length||markers.has(p.kind+':'+p.id)){if(conflicts.length)hold(p,conflicts);rows[idx]={...remote,roundGroups:structuredClone(p.local)};}
   else rows[idx]={...remote,roundGroups:merged};
  }
 }
 next.syncBlockedRecords=[...markers.values()];
 return next;
}

// A phone can be reopened without reception and continue entering scores.
// Keep the original cloud baseline of already-pending records, then extend it
// with the new offline edits relative to the cached snapshot at this reopen.
export function extendScoreRecoveryJournal(existing,delta){
 const map=new Map((existing?.version===1?existing.patches||[]:[]).map(p=>[p.kind+':'+p.id,p]));
 for(const p of delta.patches||[]){
  const key=p.kind+':'+p.id,old=map.get(key);
  const patch=old?{...p,before:old.before}:p;
  if(recordsEqual(patch.before,patch.local))map.delete(key);else map.set(key,patch);
 }
 return {version:1,patches:[...map.values()]};
}
