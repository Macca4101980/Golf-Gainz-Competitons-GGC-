import {publicVisibility} from './resultVisibility.js';
import {recordsEqual} from './editProtection.js';
import {savedUkTime,ukTime} from './eclecticEntrySchedule.js';

// Updating the publication date never changes the scoring deadline or card data.
export function releaseDatePatch(comp,value){
 if(!value)throw Error('Choose the full scores release date and time.');
 const releaseAt=savedUkTime(value);
 const old=comp.resultsEmbargo||{};
 if(!Number.isFinite(Date.parse(comp.starts))||Date.parse(releaseAt)<Date.parse(comp.starts))
  throw Error('Full scores cannot be released before scoring opens.');
 if(old.provisionalAt&&Date.parse(releaseAt)<=Date.parse(old.provisionalAt))
  throw Error('Full scores must be released after provisional scores.');
 return {...old,enabled:true,...(old.releaseMode?{releaseMode:'scheduled'}:{}),releaseAt,visibleThroughHole:old.visibleThroughHole??15};
}
export function updateFullResultsRelease(state,compId,actorId,value,expected,now=new Date()){
 const comp=state.comps.find(c=>c.id===compId);
 if(!comp||['cancelled','deleted'].includes(comp.status))throw Error('This competition cannot be edited.');
 const group=state.societies.find(g=>g.id===comp.societyId);
 if(!actorId||!(group?.ownerId===actorId||group?.admins?.includes(actorId)))throw Error('Only group organisers can change the release time.');
 if(ukTime(comp.resultsEmbargo?.releaseAt)!==expected&&ukTime(comp.resultsEmbargo?.releaseAt)!==value)
  throw Error('The release time changed in another session. Reopen the competition.');
 const resultsEmbargo=releaseDatePatch(comp,value);
 if(comp.resultsEmbargo?.enabled&&comp.resultsEmbargo.releaseAt===resultsEmbargo.releaseAt)return state;
 return {...state,comps:state.comps.map(c=>c.id===compId?{...c,resultsEmbargo,updatedAt:now.toISOString()}:c)};
}

// A partial sync can save the release even while an unrelated card is retained.
export function releaseChangeAcknowledged(coordinator,snapshot,id){
 const desired=snapshot.comps?.find(c=>c.id===id);
 const accepted=coordinator.getBaseline()?.comps?.find(c=>c.id===id);
 return !!desired?.resultsEmbargo&&!!accepted?.resultsEmbargo&&recordsEqual(accepted.resultsEmbargo,desired.resultsEmbargo);
}

export function canPreviewResults(state,comp,actorIds){
 const group=state.societies.find(g=>g.id===comp?.societyId);
 return !!group&&actorIds.filter(Boolean).some(id=>group.ownerId===id||group.admins?.includes(id)||comp.createdBy===id);
}
// A distant explicit timestamp preserves the existing server-side sharing and notification contract.
export const MANUAL_RELEASE_PENDING='9999-12-31T23:59:59.000Z';
export function configureResultsRelease(comp,mode,value){
 if(mode==='off')return {...comp.resultsEmbargo,enabled:false,releaseAt:null,releaseMode:'off',provisionalAt:null};
 if(mode==='manual')return {...comp.resultsEmbargo,enabled:true,releaseMode:'manual',releaseAt:MANUAL_RELEASE_PENDING,visibleThroughHole:comp.resultsEmbargo?.visibleThroughHole??(comp.holesMode==='front9'?6:15)};
 return {...releaseDatePatch(comp,value),releaseMode:'scheduled'};
}
export function releaseFullResults(state,compId,actorIds,expected,now=new Date()){
 const comp=state.comps.find(c=>c.id===compId);
 if(!comp||!canPreviewResults(state,comp,actorIds)||['draft','cancelled','deleted'].includes(comp.status))throw Error('Only competition organisers and admins can release scores.');
 if(!recordsEqual(comp.resultsEmbargo,expected))throw Error('Release settings changed. Reopen the leaderboard.');
 if(!publicVisibility(comp,+now).provisional)return state;
 const resultsEmbargo={...comp.resultsEmbargo,releaseAt:now.toISOString()};
 return {...state,comps:state.comps.map(c=>c.id===compId?{...c,resultsEmbargo,updatedAt:now.toISOString()}:c)};
}
