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
 return {...old,enabled:true,releaseAt,visibleThroughHole:old.visibleThroughHole??15};
}
export function updateFullResultsRelease(state,compId,actorId,value,expected,now=new Date()){
 const comp=state.comps.find(c=>c.id===compId);
 if(!comp||!comp.leagueId||['cancelled','deleted'].includes(comp.status))throw Error('This league week cannot be edited.');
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
