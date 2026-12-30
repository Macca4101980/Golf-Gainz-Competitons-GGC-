/** Keep a committed baseline and retain every unacknowledged change.
 * A failed write must never advance the baseline or discard pending work.
 * The queue serialises saves from a single device.
 */
import {planRecordChanges,RECORD_COLLECTIONS} from './recordChanges.js';
import {changedFields,reconcileRecord,recordsEqual} from './editProtection.js';
import {saveFailureReason} from './saveFailureReason.js';
import {mergeScorecardConflict} from './scorecardConflict.js';
import {roundGroupSavePlan} from './roundGroupSave.js';

// Audit history is append-only operational evidence, not interactive app
// state. Loading thousands of historical rows during a pull refresh can exceed
// a mobile browser's memory/localStorage budget and must never gate scoring.
const INTERACTIVE_RECORD_COLLECTIONS=RECORD_COLLECTIONS.filter(kind=>kind!=='audit');

function mergeAppendOnlyIds(baseline=[],local=[],remote=[],field='entries'){
 const base=new Set((baseline||[]).map(String)),mine=new Set((local||[]).map(String)),theirs=new Set((remote||[]).map(String));
 if([...base].some(id=>!mine.has(id)||!theirs.has(id)))return {merged:[...(remote||[])],conflicts:[field+' removal requires review']};
 return {merged:[...new Set([...(remote||[]),...(local||[])])],conflicts:[]};
}
function mergeHoleArray(baseline=[],local=[],remote=[],field='gross'){
 const merged=structuredClone(remote||[]),conflicts=[];
 for(let hole=0;hole<Math.max(baseline?.length||0,local?.length||0,remote?.length||0);hole++){
  if(JSON.stringify(local?.[hole])===JSON.stringify(baseline?.[hole]))continue;
  if(JSON.stringify(remote?.[hole])!==JSON.stringify(baseline?.[hole])&&JSON.stringify(remote?.[hole])!==JSON.stringify(local?.[hole])){conflicts.push(field+'['+hole+']');continue}
  merged[hole]=structuredClone(local?.[hole]);
 }
 return {merged,conflicts};
}
export function mergeRoundGroups(baseline=[],local=[],remote=[]){
 const conflicts=[],base=new Map((baseline||[]).map(x=>[String(x.id),x])),mine=new Map((local||[]).map(x=>[String(x.id),x])),theirs=new Map((remote||[]).map(x=>[String(x.id),x]));
 for(const [id,group] of base){if(!mine.has(id)||!theirs.has(id))return {merged:structuredClone(remote||[]),conflicts:['roundGroups deletion requires review']};}
 const addedLocal=[...mine.entries()].filter(([id])=>!base.has(id)),addedRemote=[...theirs.entries()].filter(([id])=>!base.has(id));
 for(const [,a] of addedLocal)for(const [,b] of addedRemote){
  const ap=[...(a.playerIds||[])].map(String).sort().join('|'),bp=[...(b.playerIds||[])].map(String).sort().join('|');
  if(ap&&ap===bp&&String(a.id)!==String(b.id))return {merged:structuredClone(remote||[]),conflicts:['roundGroups for the same golfers require review']};
 }
 const out=[];
 for(const id of new Set([...theirs.keys(),...mine.keys()])){
  const b=base.get(id),m=mine.get(id),r=theirs.get(id);
  if(b&&m&&r){
   const gross=mergeHoleArray(b.teamGross||[],m.teamGross||[],r.teamGross||[],'teamGross');
   if(gross.conflicts.length)conflicts.push(...gross.conflicts.map(x=>'roundGroups/'+id+'/'+x));
   const drives=mergeHoleArray(b.selectedDrivePlayerIds||[],m.selectedDrivePlayerIds||[],r.selectedDrivePlayerIds||[],'selectedDrivePlayerIds');
   if(drives.conflicts.length)conflicts.push(...drives.conflicts.map(x=>'roundGroups/'+id+'/'+x));
   const localMeta={...m};
   for(const field of ['teamGross','selectedDrivePlayerIds']){
    if(Object.hasOwn(r,field))localMeta[field]=structuredClone(r[field]);
    else delete localMeta[field];
   }
   const dirty=changedFields(b,localMeta).filter(f=>!['startedAt','startedBy','updatedAt'].includes(f));
   const result=reconcileRecord({baseline:b,local:localMeta,remote:r,dirtyFields:dirty});
   if(result.conflicts.length)conflicts.push(...result.conflicts.map(x=>'roundGroups/'+id+'/'+x));
   if([b,m,r].some(group=>Object.hasOwn(group,'teamGross')))result.merged.teamGross=gross.merged;
   if([b,m,r].some(group=>Object.hasOwn(group,'selectedDrivePlayerIds')))result.merged.selectedDrivePlayerIds=drives.merged;
   if(JSON.stringify(m.startedAt)!==JSON.stringify(b.startedAt))result.merged.startedAt=m.startedAt;
   if(JSON.stringify(m.startedBy)!==JSON.stringify(b.startedBy))result.merged.startedBy=m.startedBy;
   if(m.updatedAt&&Date.parse(m.updatedAt)>(Date.parse(r.updatedAt||'')||0))result.merged.updatedAt=m.updatedAt;
   out.push(result.merged);
  }else if(m&&r){
   const result=reconcileRecord({baseline:{},local:m,remote:r,dirtyFields:changedFields({},m).filter(f=>!['startedAt','startedBy','updatedAt'].includes(f))});
   if(result.conflicts.length)conflicts.push(...result.conflicts.map(x=>'roundGroups/'+id+'/'+x));
   if(m.startedAt!==undefined)result.merged.startedAt=m.startedAt;
   if(m.startedBy!==undefined)result.merged.startedBy=m.startedBy;
   out.push(result.merged);
  }else out.push(structuredClone(m||r));
 }
 return {merged:out,conflicts};
}

function mergeCompetitionGroups(before,local,remote,dirty){
 const groups=mergeRoundGroups(before.roundGroups||[],local.roundGroups||[],remote.roundGroups||[]);
 const result=reconcileRecord({baseline:before,local,remote,dirtyFields:dirty.filter(field=>!['updatedAt','roundGroups'].includes(field))});
 result.merged.roundGroups=groups.merged;result.conflicts.push(...groups.conflicts);
 return result;
}

export function createRecordSaveCoordinator(store){
 let baseline=null;
 let pending=Promise.resolve();
 let generation=0;
 let latestDesired=null;
 let inFlight=null;
 let initialization=null;
 let initializationSignature=null;
 let lastFailure=null;
 let failedDesired=null;
 const blockedRecords=new Map();
 const failureListeners=new Set();
 function subscribeFailures(listener){failureListeners.add(listener);return ()=>failureListeners.delete(listener)}
 function signalFailure(){for(const listener of failureListeners){try{listener()}catch{/* Observers never influence saves. */}}}
 // A verified baseline must not be silently replaced by a later cloud refresh.
 function initialize(snapshot){if(baseline!==null)throw Error('GGC_BASELINE_ALREADY_INITIALIZED');baseline=structuredClone(snapshot);latestDesired=null;failedDesired=null;lastFailure=null;generation++;for(const record of snapshot.syncBlockedRecords||[]){if(RECORD_COLLECTIONS.includes(record.kind)&&record.id!=null&&Array.isArray(record.conflicts))blockedRecords.set(record.kind+':'+record.id,structuredClone(record));}}
 async function initializeFromCloud(snapshot){
  if(baseline!==null)throw Error('GGC_BASELINE_ALREADY_INITIALIZED');
  const signature=JSON.stringify(snapshot);
  if(initialization){if(signature!==initializationSignature)throw Error('GGC_BASELINE_INITIALIZATION_IN_PROGRESS');return initialization;}
  initializationSignature=signature;
  initialization=(async()=>{
  // Validate every cloud record/version before enabling writes. Never assume a local snapshot is authoritative.
  const cloud=structuredClone(snapshot);
  for(const kind of RECORD_COLLECTIONS){
   if(!Array.isArray(cloud[kind]))continue;
   for(const record of cloud[kind]){
    if(record?.id==null)throw Error('GGC_RECORD_ID_REQUIRED: '+kind);
    const remote=await store.load(kind,String(record.id));
    if(remote===null)throw Error('GGC_RECORD_MIGRATION_REQUIRED: '+kind+'/'+record.id);
    if(JSON.stringify(remote)!==JSON.stringify(record))throw Error('GGC_RECORD_BASELINE_MISMATCH: '+kind+'/'+record.id);
   }
  }
  initialize(cloud);
  })();
  try{return await initialization}finally{initialization=null;initializationSignature=null}
 }

 async function initializeFromRecords(snapshot){
  if(baseline!==null)throw Error('GGC_BASELINE_ALREADY_INITIALIZED');
  if(!store.loadAll)throw Error('GGC_RECORD_LIST_UNAVAILABLE');
  const kinds=RECORD_COLLECTIONS;
  const records=await store.loadAll(kinds);
  if(baseline!==null)throw Error('GGC_BASELINE_ALREADY_INITIALIZED');
  const next=structuredClone(snapshot);
  for(const kind of kinds)next[kind]=records[kind];
  initialize(next);
  return structuredClone(next);
 }
 async function acceptRemoteRecord(kind,id,{canCommit=()=>true,currentSnapshot=null}={}){
  if(!baseline||lastFailure||failedDesired)return null;
  // Legacy callers must keep their non-blocking behavior: if a save is pending,
  // defer the remote read instead of waiting on that save. Realtime form callers
  // provide a live snapshot, so they may safely wait and then reconcile fields.
  if(!currentSnapshot&&latestDesired&&planRecordChanges(baseline,latestDesired).length)return null;
  if(currentSnapshot){
   await pending;
   if(!baseline||lastFailure||failedDesired)return null;
  }
  // Reconcile a realtime record against the live form snapshot. This preserves
  // locally edited fields while allowing unrelated remote fields (including
  // different scorecard holes) to appear immediately.
  const desiredAtRead=latestDesired;
  const original=structuredClone(baseline),desired=structuredClone(currentSnapshot||latestDesired||baseline);
  if(!Array.isArray(original[kind])||!Array.isArray(desired[kind]))return null;
  const before=original[kind].find(r=>String(r?.id)===String(id));
  const local=desired[kind].find(r=>String(r?.id)===String(id));
  if(before!==undefined&&local===undefined)return {conflicts:[kind+'/'+id+'/local deletion requires review']};
  const staged=store.loadStaged?await store.loadStaged(kind,String(id)):null;
  const remote=staged?staged.record:await store.load(kind,String(id));
  // An edit can be enqueued while load is awaiting the network, before its save
  // advances baseline. Never return the older desired snapshot over that edit.
  if(latestDesired!==desiredAtRead||lastFailure||failedDesired||JSON.stringify(baseline)!==JSON.stringify(original)||!canCommit())return null;
  const dirty=before!==undefined&&local!==undefined?changedFields(before,local):[];
  let merged=remote;
  if(dirty.length){
   if(!remote)return {conflicts:[kind+'/'+id+'/record deleted remotely']};
   const result=kind==='cards'
    ?mergeScorecardConflict({baseline:before,local,remote})
    :kind==='comps'&&dirty.includes('roundGroups')?mergeCompetitionGroups(before,local,remote,dirty):reconcileRecord({baseline:before,local,remote,dirtyFields:dirty.filter(field=>field!=='updatedAt')});
   if(result.conflicts.length)return {conflicts:result.conflicts.map(field=>kind+'/'+id+'/'+field)};
   merged=result.merged;
   if(local.updatedAt!==undefined&&local.updatedAt!==before.updatedAt)merged.updatedAt=local.updatedAt;
  }
  const nextBaseline=structuredClone(original),nextDesired=structuredClone(desired);
  const replace=(collection,value)=>{
   const i=collection.findIndex(r=>String(r?.id)===String(id));
   if(i>=0)collection.splice(i,1);
   if(value!==null)collection.push(structuredClone(value));
  };
  replace(nextBaseline[kind],remote);
  replace(nextDesired[kind],merged);
  if(staged)store.commitStagedReads([staged]);
  baseline=nextBaseline;
  latestDesired=nextDesired;
  return structuredClone(nextDesired);
 }
 async function catchUpFromCloud(){
  if(!baseline||lastFailure||failedDesired||!store.loadAll)return null;
  await pending;
  const original=JSON.stringify(baseline);
  if(lastFailure||failedDesired||(latestDesired&&JSON.stringify(latestDesired)!==original))return null;
  const kinds=RECORD_COLLECTIONS;
  const staged=await store.loadAll(kinds,{commitVersions:false});
  const records=staged.records;
  if(lastFailure||failedDesired||JSON.stringify(baseline)!==original||(latestDesired&&JSON.stringify(latestDesired)!==original))return null;
  const next=structuredClone(baseline);
  for(const kind of kinds)next[kind]=records[kind];
  store.commitLoadedVersions(staged.versions);
  baseline=structuredClone(next);
  latestDesired=structuredClone(next);
  return next;
 }
 async function reconcileRecordsFromCloud(currentSnapshot,{canCommit=()=>true}={}){
  if(!baseline||lastFailure||failedDesired||!store.loadAll)return null;
  await pending;
  if(lastFailure||failedDesired)return null;
  const start=structuredClone(baseline);
  const staged=await store.loadAll(INTERACTIVE_RECORD_COLLECTIONS,{commitVersions:false});
  if(JSON.stringify(baseline)!==JSON.stringify(start)||lastFailure||failedDesired||!canCommit())return null;
  const next=structuredClone(currentSnapshot);
  const nextBaseline=structuredClone(start);
  const acceptedVersions=new Map();
  let accepted=0,protectedRecords=0;
  const protectedDetails=[];
  for(const kind of INTERACTIVE_RECORD_COLLECTIONS){
   const base=new Map((start[kind]||[]).map(record=>[String(record.id),record]));
   const local=new Map((currentSnapshot[kind]||[]).map(record=>[String(record.id),record]));
   const remote=new Map((staged.records[kind]||[]).map(record=>[String(record.id),record]));
   const ids=new Set([...base.keys(),...local.keys(),...remote.keys()]);
   const output=[];
   for(const id of ids){
    const before=base.get(id),mine=local.get(id),theirs=remote.get(id);
    if(JSON.stringify(mine)!==JSON.stringify(before)){
     const dirtyFields=changedFields(before,mine);
     // Merge unrelated remote fields without replacing locally edited fields.
     // Preserve the original acknowledged baseline/version so conflicting writes
     // must pass optimistic concurrency checks before reaching Supabase.
     const merged=(before!==undefined&&mine!==undefined&&theirs!==undefined)
      ?reconcileRecord({baseline:before,local:mine,remote:theirs,dirtyFields})
      :{merged:mine,conflicts:[]};
     if(mine!==undefined)output.push(merged.merged);
     protectedDetails.push({kind,id,reason:before===undefined?'local-only':mine===undefined?'locally-removed':'locally-modified',changedFields:dirtyFields,conflicts:merged.conflicts});
     protectedRecords++;
     continue;
    }
    if(theirs!==undefined)output.push(theirs);
    if(JSON.stringify(theirs)!==JSON.stringify(before))accepted++;
    const versionKey=kind+':'+id;
    if(staged.versions.has(versionKey))acceptedVersions.set(versionKey,staged.versions.get(versionKey));
   }
   next[kind]=output;
   nextBaseline[kind]=structuredClone(output.filter(record=>JSON.stringify(local.get(String(record.id)))===JSON.stringify(base.get(String(record.id)))));
   // Retain the original acknowledged version of every locally edited record.
   for(const [id,record] of base){if(JSON.stringify(local.get(id))!==JSON.stringify(record)){
    const i=nextBaseline[kind].findIndex(x=>String(x.id)===id);
    if(i>=0)nextBaseline[kind][i]=structuredClone(record);else nextBaseline[kind].push(structuredClone(record));
   }}
  }
  if(!canCommit())return null;
  baseline=nextBaseline;
  store.commitLoadedVersions(acceptedVersions);
  if(!protectedRecords)latestDesired=structuredClone(baseline);
  return {snapshot:next,accepted,protectedRecords,protectedDetails};
 }
 /** Rebase a rejected card save against the server without ever dropping a hole edit.
  * Return conflicts for human review instead of automatically choosing a winner.
  */
 async function recoverVersionConflict(currentSnapshot,{canCommit=()=>true,isolateConflicts=false}={}){
  if(!baseline||!lastFailure||!/(GGC_VERSION_CONFLICT|GGC_ACCESS_DENIED|GGC_RECORD_ALREADY_EXISTS)/.test(lastFailure.message||''))return null;
  await pending;
  const original=structuredClone(baseline);
  const changes=planRecordChanges(original,currentSnapshot);
  if(!changes.length)return null;
  // Deletes need explicit review; additions and field edits can be safely rebased
  // when the remote row is absent or the edited fields do not conflict.
  if(!isolateConflicts&&changes.some(change=>change.deleted))
   return {conflicts:changes.filter(change=>change.deleted).map(change=>change.kind+'/'+change.id+'/deletion requires review')};
  const rebased=structuredClone(currentSnapshot),remoteBaseline=structuredClone(original);
  const conflicts=[],conflictDetails=[],stagedReads=[];
  const nextBlocked=new Map();
  for(const change of changes){
   const kind=change.kind;
   const block=messages=>{nextBlocked.set(kind+':'+change.id,{kind,id:change.id,conflicts:messages});conflicts.push(...messages)};
   if(change.deleted){block([kind+'/'+change.id+'/deletion requires review']);continue;}
   const before=(original[kind]||[]).find(record=>String(record.id)===change.id);
   const mine=(currentSnapshot[kind]||[]).find(record=>String(record.id)===change.id);
   if(!mine)return {conflicts:[kind+'/'+change.id+'/local record missing requires review']};
   // A different device/admin may already have recovered this golfer's card
   // under another ID. Preserve the local copy for review rather than creating
   // a second competing card and changing historical League results.
   if(kind==='cards'&&!before&&mine.compId&&mine.playerId&&
      (original.cards||[]).some(card=>String(card.id)!==change.id&&card.compId===mine.compId&&card.playerId===mine.playerId)){
    block(['cards/'+change.id+'/another scorecard for this golfer and competition requires review']);
    continue;
   }
   const staged=store.loadStaged?await store.loadStaged(kind,change.id):null;
   const remote=staged?staged.record:await store.load(kind,change.id);
   const held=blockedRecords.get(kind+':'+change.id);
   // Reopening establishes a fresh cloud baseline. That must not turn a
   // previously disputed local score into an apparently uncontested new edit.
   if(held&&!recordsEqual(remote,mine)){block(held.conflicts);continue;}
   if(!before){
    if(remote===null){if(staged)stagedReads.push(staged);continue;} // Keep the local insert pending; enqueue will verify the ID is still absent.
    if(recordsEqual(remote,mine)){
     rebased[kind]=rebased[kind].map(record=>String(record.id)===change.id?remote:record);
     if(!remoteBaseline[kind].some(record=>String(record.id)===change.id))remoteBaseline[kind].push(remote);
     if(staged)stagedReads.push(staged);
     continue;
    }
    block(['new '+kind+' record already exists remotely: '+change.id]);
    continue;
   }
   if(!remote){if(!isolateConflicts)return {conflicts:[kind+' record deleted remotely: '+change.id]};block([kind+' record deleted remotely: '+change.id]);continue;}
   let result;
   if(kind==='cards'){
    result=mergeScorecardConflict({baseline:before,local:mine,remote});
   }else{
    let localForMerge=structuredClone(mine);
    if(kind==='comps'){
     const entries=mergeAppendOnlyIds(before.entries||[],mine.entries||[],remote.entries||[],'entries');
     const groups=mergeRoundGroups(before.roundGroups||[],mine.roundGroups||[],remote.roundGroups||[]);
     if(entries.conflicts.length||groups.conflicts.length){
      block([...entries.conflicts.map(x=>'comps/'+change.id+'/'+x),...groups.conflicts.map(x=>'comps/'+change.id+'/'+x)]);
      continue;
     }
     if(JSON.stringify(mine.entries||[])!==JSON.stringify(before.entries||[])||JSON.stringify(remote.entries||[])!==JSON.stringify(before.entries||[]))localForMerge.entries=entries.merged;
     if(JSON.stringify(mine.roundGroups||[])!==JSON.stringify(before.roundGroups||[])||JSON.stringify(remote.roundGroups||[])!==JSON.stringify(before.roundGroups||[]))localForMerge.roundGroups=groups.merged;
    }
    const dirty=changedFields(before,localForMerge).filter(field=>field!=='updatedAt'&&!(kind==='comps'&&['entries','roundGroups'].includes(field)));
    result=reconcileRecord({baseline:before,local:localForMerge,remote,dirtyFields:dirty});
    if(kind==='comps'){
     if(Object.prototype.hasOwnProperty.call(localForMerge,'entries'))result.merged.entries=structuredClone(localForMerge.entries);
     if(Object.prototype.hasOwnProperty.call(localForMerge,'roundGroups'))result.merged.roundGroups=structuredClone(localForMerge.roundGroups);
    }
    if(kind==='societies'){
     if(dirty.includes('members')&&!result.conflicts.includes('members'))result.conflicts.push('members require authoritative membership action');
     if(dirty.some(field=>['ownerId','admins'].includes(field)))result.conflicts.push('membership permissions require review');
    }
    if(Object.prototype.hasOwnProperty.call(mine,'updatedAt')&&JSON.stringify(mine.updatedAt)!==JSON.stringify(before.updatedAt))result.merged.updatedAt=structuredClone(mine.updatedAt);
   }
   if(result.conflicts.length){
    block(result.conflicts.map(field=>(kind==='cards'?'':kind+'/')+change.id+'/'+field));
    if(kind==='cards')for(const field of result.conflicts){const match=/^gross\[(\d+)\]$/.exec(field);if(match){const hole=Number(match[1]);conflictDetails.push({cardId:change.id,playerId:mine.playerId,compId:mine.compId,hole,localScore:mine.gross?.[hole]??'',cloudScore:remote.gross?.[hole]??''});}}
    continue;
   }
   rebased[kind]=rebased[kind].map(record=>String(record.id)===change.id?result.merged:record);
   remoteBaseline[kind]=remoteBaseline[kind].map(record=>String(record.id)===change.id?remote:record);
   if(staged)stagedReads.push(staged);
  }
  // The form can change before its debounce enqueues the next desired snapshot.
  // Recheck that live form as well as the queue before advancing either baseline.
  if(!canCommit())return null;
  if(conflicts.length&&!isolateConflicts)return {conflicts,conflictDetails};
  if(JSON.stringify(baseline)!==JSON.stringify(original))return null;
  if(JSON.stringify(currentSnapshot)!==JSON.stringify(latestDesired))return null;
  if(stagedReads.length)store.commitStagedReads(stagedReads);
  baseline=remoteBaseline;
  blockedRecords.clear();
  for(const [key,record] of nextBlocked)blockedRecords.set(key,record);
  if(isolateConflicts||Object.hasOwn(rebased,'syncBlockedRecords'))rebased.syncBlockedRecords=structuredClone([...nextBlocked.values()]);
  latestDesired=structuredClone(rebased);
  failedDesired=conflicts.length?structuredClone(rebased):null;
  lastFailure=conflicts.length?new Error('GGC_VERSION_CONFLICT: '+conflicts.join('; ')):null;
  return {snapshot:rebased,conflicts,conflictDetails};
 }
 /** Resolve only explicitly reviewed score conflicts. Recheck every remote score
  * before applying the decision; a newly changed cloud score needs new review.
  */
 async function resolveScorecardConflicts(currentSnapshot,decisions,expectedDetails){
  if(!baseline||!lastFailure||!/GGC_VERSION_CONFLICT/.test(lastFailure.message||''))throw Error('GGC_CONFLICT_NOT_ACTIVE');
  await pending;
  if(JSON.stringify(currentSnapshot)!==JSON.stringify(latestDesired))throw Error('GGC_LOCAL_CHANGES_SINCE_REVIEW');
  const original=structuredClone(baseline);
  const changes=planRecordChanges(original,currentSnapshot);
  if(!changes.length||changes.some(c=>c.kind!=='cards'||c.deleted))throw Error('GGC_UNSUPPORTED_CONFLICT');
  const rebased=structuredClone(currentSnapshot),remoteBaseline=structuredClone(original);
  for(const change of changes){
   const before=(original.cards||[]).find(x=>String(x.id)===change.id);
   const mine=(currentSnapshot.cards||[]).find(x=>String(x.id)===change.id);
   if(!before||!mine)throw Error('GGC_CARD_MISSING');
   const remote=await store.load('cards',change.id);
   if(!remote)throw Error('GGC_CARD_DELETED');
   const {merged,conflicts}=mergeScorecardConflict({baseline:before,local:mine,remote});
   for(const field of conflicts){
    const match=/^gross\[(\d+)\]$/.exec(field);
    if(!match)throw Error('GGC_OTHER_CONFLICT_REQUIRES_REVIEW: '+field);
    const hole=Number(match[1]),key=change.id+'/gross['+hole+']';
    const expected=expectedDetails.find(d=>d.cardId===change.id&&d.hole===hole);
    if(!expected||JSON.stringify(remote.gross?.[hole]??'')!==JSON.stringify(expected.cloudScore))throw Error('GGC_CLOUD_SCORE_CHANGED_AGAIN');
    if(!Object.prototype.hasOwnProperty.call(decisions,key))throw Error('GGC_SCORE_DECISION_REQUIRED');
    merged.gross[hole]=decisions[key];
   }
   // A conflict that disappeared since review is also a new cloud state: request review again.
   for(const detail of expectedDetails.filter(d=>d.cardId===change.id)){
    if(JSON.stringify(remote.gross?.[detail.hole]??'')!==JSON.stringify(detail.cloudScore))throw Error('GGC_CLOUD_SCORE_CHANGED_AGAIN');
   }
   rebased.cards=rebased.cards.map(x=>String(x.id)===change.id?merged:x);
   remoteBaseline.cards=remoteBaseline.cards.map(x=>String(x.id)===change.id?remote:x);
  }
  if(JSON.stringify(baseline)!==JSON.stringify(original)||JSON.stringify(latestDesired)!==JSON.stringify(currentSnapshot))throw Error('GGC_CONFLICT_STATE_CHANGED');
  if(Object.hasOwn(rebased,'syncBlockedRecords'))rebased.syncBlockedRecords=[];
  baseline=remoteBaseline;latestDesired=structuredClone(rebased);lastFailure=null;failedDesired=null;blockedRecords.clear();
  return rebased;
 }
 async function acceptReviewedCloudRecord(currentSnapshot,kind,id,expectedRemote,{canCommit=()=>true}={}){
  if(!baseline||!blockedRecords.has(kind+':'+id))throw Error('This record is no longer awaiting review.');
  await pending;
  const original=JSON.stringify(baseline),desiredAtRead=latestDesired;
  const staged=store.loadStaged?await store.loadStaged(kind,id):null;
  const remote=staged?staged.record:await store.load(kind,id);
  if(!remote||!recordsEqual(remote,expectedRemote))throw Error('The saved copy changed. Review it again.');
  if(!canCommit()||JSON.stringify(baseline)!==original||latestDesired!==desiredAtRead)throw Error('Changes are still saving. Review again when they finish.');
  if(staged)store.commitStagedReads([staged]);
  const next=structuredClone(currentSnapshot);
  next[kind]=next[kind].map(r=>String(r.id)===String(id)?structuredClone(remote):r);
  baseline[kind]=baseline[kind].map(r=>String(r.id)===String(id)?structuredClone(remote):r);
  blockedRecords.delete(kind+':'+id);
  next.syncBlockedRecords=structuredClone([...blockedRecords.values()]);
  generation++;latestDesired=structuredClone(next);failedDesired=null;lastFailure=null;
  return next;
 }
 function enqueue(snapshot,{priorityRecords=[],onPrioritySaved}={}){
  // A debounced save of the same state must not supersede a submit in flight.
  if(inFlight&&inFlight.desired===latestDesired&&inFlight.generation===generation&&recordsEqual(snapshot,latestDesired)&&!priorityRecords.length)return inFlight.result;
  const desired=structuredClone(snapshot),requestGeneration=generation;
  latestDesired=desired;
  const work=async()=>{
   if(requestGeneration!==generation)throw Error('GGC_BASELINE_CHANGED');
   if(!baseline)throw Error('GGC_BASELINE_REQUIRED');
   // Only the newest snapshot may be persisted; an older queued snapshot must never roll back a newer edit.
   if(desired!==latestDesired)return 0;
   const changes=planRecordChanges(baseline,desired);
   // Persist new golfers before any group reference to them. Membership itself is managed by the authoritative membership API.
   const priority=new Set(priorityRecords.map(({kind,id})=>kind+':'+id));
   const rank=c=>c.kind==='players'&&!c.deleted?0:priority.has(c.kind+':'+c.id)&&!c.deleted?1:2;
   const ordered=[...changes].sort((a,b)=>rank(a)-rank(b));
   const pendingFailures=[];
   let savedCount=0,priorityReported=false;
   const reportPriority=()=>{if(!priorityReported){priorityReported=true;onPrioritySaved?.(savedCount)}};
   for(const change of ordered){
    if(requestGeneration!==generation)throw Error('GGC_BASELINE_CHANGED');
    // Skip stale queued writes when a more recent snapshot has superseded this one.
    if(desired!==latestDesired)return 0;
    if(rank(change)===2)reportPriority();
    if(change.kind==='cards'&&!change.deleted&&change.data.compId&&change.data.playerId&&
       !(baseline.cards||[]).some(card=>String(card.id)===change.id)&&
       (baseline.cards||[]).some(card=>card.compId===change.data.compId&&card.playerId===change.data.playerId)){
     blockedRecords.set('cards:'+change.id,{kind:'cards',id:change.id,conflicts:['cards/'+change.id+'/another scorecard for this golfer and competition requires review']});
    }
    const blocked=blockedRecords.get(change.kind+':'+change.id);
    if(blocked){
     pendingFailures.push({kind:change.kind,id:change.id,error:new Error('GGC_VERSION_CONFLICT ['+change.kind+'/'+change.id+']: '+blocked.conflicts.join('; '))});
     continue;
    }
    try{
    const groupPlan=change.kind==='comps'&&!change.deleted&&store.saveRoundGroup?roundGroupSavePlan((baseline.comps||[]).find(record=>String(record.id)===change.id),change.data):null;
    if(groupPlan)await store.saveRoundGroup(groupPlan);
    else {
    // New records must first establish that the ID is absent remotely.
    if(!store.hasBaseline(change.kind,change.id)){
     if((baseline[change.kind]||[]).some(record=>String(record.id)===change.id))throw Error('GGC_VERSION_CONFLICT: acknowledged record needs reconciliation');
     const existing=await store.load(change.kind,change.id);
     if(existing!==null)throw Error('GGC_RECORD_ALREADY_EXISTS: '+change.kind+'/'+change.id);
    }
     if(store.hasBaseline(change.kind,change.id)&&store.saveFields){
      const before=(baseline[change.kind]||[]).find(record=>String(record?.id)===change.id)||{};
      await store.saveFields(change.kind,change.id,change.data,change.deleted?[]:changedFields(before,change.data),{deleted:change.deleted});
     }else await store.save(change.kind,change.id,change.data,{deleted:change.deleted});
    }
    }catch(error){
     const failure=new Error('GGC_RECORD_SAVE_FAILED ['+change.kind+'/'+change.id+']: '+(error?.message||String(error)),{cause:error});
     // A retained historical playing-group or card edit must not prevent another
     // competition and its cards from reaching the server. Each later write
     // still passes its own version and permission checks. Keep the failed
     // record's baseline unchanged and report it as pending afterwards.
     // Stop on deletes, golfer failures and transport errors: these may be
     // dependencies or a connection failure rather than an isolated edit.
     if(['comps','cards'].includes(change.kind)&&!change.deleted&&/GGC_ACCESS_DENIED|GGC_VERSION_CONFLICT/.test(error?.message||'')){
      pendingFailures.push({kind:change.kind,id:change.id,error:failure});
      continue;
     }
     failure.savedCount=savedCount;
     failure.failedRecords=[...pendingFailures.map(({kind,id})=>({kind,id})),{kind:change.kind,id:change.id}];
     failure.recordFailures=[...pendingFailures,{kind:change.kind,id:change.id,error:failure}].map(({kind,id,error})=>({kind,id,reason:saveFailureReason(error)}));
     failure.blockedRecords=structuredClone([...blockedRecords.values()]);
     throw failure;
    }
    // Acknowledge only this confirmed record; preserve other pending edits.
    const collection=baseline[change.kind];
    const index=collection.findIndex(record=>String(record?.id)===change.id);
    if(change.deleted){if(index>=0)collection.splice(index,1);}
    else if(index>=0)collection[index]=structuredClone(change.data);
    else collection.push(structuredClone(change.data));
    savedCount++;
   }
   reportPriority();
   if(pendingFailures.length){
    const error=new Error(pendingFailures.map(record=>record.error.message).join('; '),{cause:pendingFailures[0].error});
    error.savedCount=savedCount;
    error.failedRecords=pendingFailures.map(({kind,id})=>({kind,id}));
    error.recordFailures=pendingFailures.map(({kind,id,error})=>({kind,id,reason:saveFailureReason(error)}));
    error.blockedRecords=structuredClone([...blockedRecords.values()]);
    throw error;
   }
   return changes.length;
  };
  const result=pending.then(work);
  inFlight={desired,generation:requestGeneration,result};
  pending=result.then(value=>{if(desired===latestDesired){lastFailure=null;failedDesired=null;}return value},error=>{lastFailure=error;failedDesired=desired;signalFailure()});
  void pending.then(()=>{if(inFlight?.result===result)inFlight=null});
  return result;
 }
  return {subscribeFailures,acceptReviewedCloudRecord,initialize,initializeFromCloud,initializeFromRecords,acceptRemoteRecord,catchUpFromCloud,reconcileRecordsFromCloud,recoverVersionConflict,resolveScorecardConflicts,enqueue,isInitialized:()=>baseline!==null,getScoreBaseline:()=>baseline&&{cards:baseline.cards||[],comps:baseline.comps||[]},getBaseline:()=>baseline&&structuredClone(baseline),getDesired:()=>latestDesired&&structuredClone(latestDesired),getLastFailure:()=>lastFailure,getFailedDesired:()=>failedDesired&&structuredClone(failedDesired)};
}
