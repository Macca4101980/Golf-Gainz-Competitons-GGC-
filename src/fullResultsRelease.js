import {publicVisibility,competitionHoleNumbers,configuredHiddenHoles} from './resultVisibility.js';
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
export function configureResultsRelease(comp,mode,value,hiddenHoles){
 if(mode==='off')return {...comp.resultsEmbargo,enabled:false,releaseAt:null,releaseMode:'off',provisionalAt:null};
 if(!['manual','scheduled'].includes(mode))throw Error('Choose a valid release option.');
 const active=competitionHoleNumbers(comp);
 const selected=hiddenHoles===undefined?configuredHiddenHoles(comp):hiddenHoles;
 if(!Array.isArray(selected)||!selected.length||selected.length>=active.length||new Set(selected).size!==selected.length||selected.some(n=>!active.includes(n)))throw Error('Select at least one hidden hole and leave at least one hole visible.');
 const hidden=[...selected].sort((a,b)=>a-b);
 const next=mode==='manual'?{...comp.resultsEmbargo,enabled:true,releaseMode:'manual',releaseAt:MANUAL_RELEASE_PENDING}:{...releaseDatePatch(comp,value),releaseMode:'scheduled'};
 // Legacy clients hide everything after the first hidden hole. New clients
 // use the exact explicit set. Never write scores when changing visibility.
 return {...next,hiddenHoles:hidden,visibleThroughHole:Math.max(0,hidden[0]-1)};
}
export function releaseFullResults(state,compId,actorIds,expected,now=new Date()){
 const comp=state.comps.find(c=>c.id===compId);
 if(!comp||!canPreviewResults(state,comp,actorIds)||['draft','cancelled','deleted'].includes(comp.status))throw Error('Only competition organisers and admins can release scores.');
 if(!recordsEqual(comp.resultsEmbargo,expected))throw Error('Release settings changed. Reopen the leaderboard.');
 if(!publicVisibility(comp,+now).provisional)return state;
 const resultsEmbargo={...comp.resultsEmbargo,releaseAt:now.toISOString()};
 return {...state,comps:state.comps.map(c=>c.id===compId?{...c,resultsEmbargo,updatedAt:now.toISOString()}:c)};
}

// Organiser-only release configuration save, independent of the scoring form.
// Compare the entire previous release settings so another admin's change is
// never overwritten by an old management screen.
export function updateResultsReleaseSettings(state,compId,actorIds,mode,date,holes,expected,now=new Date()){
 const comp=state.comps.find(c=>c.id===compId);
 if(!comp||!canPreviewResults(state,comp,actorIds)||['cancelled','deleted'].includes(comp.status))throw Error('Only competition organisers and admins can configure release settings.');
 if(!recordsEqual(comp.resultsEmbargo,expected))throw Error('Release settings changed in another session. Reopen the competition.');
 const resultsEmbargo=configureResultsRelease(comp,mode,date,holes);
 if(recordsEqual(comp.resultsEmbargo,resultsEmbargo))return state;
 return {...state,comps:state.comps.map(c=>c.id===compId?{...c,resultsEmbargo,updatedAt:now.toISOString()}:c)};
}
