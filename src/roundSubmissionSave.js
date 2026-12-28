import {recordsEqual} from './editProtection.js';

// A successful submit must acknowledge the exact submitted cards, their
// competition, audit entry and any affected matchplay series. Other local
// drafts may remain pending without making this particular submit fail.
export function roundSubmissionAcknowledged(coordinator,desired,{compId,cardIds=[],auditId,leagueId,groupId,requireSubmitted=true}={}){
 const baseline=coordinator?.getBaseline();
 if(!baseline||!compId||(!cardIds.length&&!groupId)||!auditId)return false;
 const exact=(kind,id,check=()=>true)=>{
  const wanted=desired?.[kind]?.find(row=>row.id===id);
  const saved=baseline[kind]?.find(row=>row.id===id);
  return !!wanted&&!!saved&&check(wanted)&&recordsEqual(wanted,saved);
 };
 return exact('comps',compId,comp=>!groupId||(comp.roundGroups||[]).some(g=>g.id===groupId&&(!requireSubmitted||g.submitted===true)))&&exact('audit',auditId)&&
  cardIds.every(id=>exact('cards',id,card=>card.compId===compId&&card.submitted===true))&&
  (!leagueId||exact('leagues',leagueId));
}

export function roundSubmissionPriority({compId,cardIds=[],auditId,leagueId,groupId,requireSubmitted=true}={}){
 if(!compId||(!cardIds.length&&!groupId)||!auditId)return [];
 return [{kind:'comps',id:compId},...cardIds.map(id=>({kind:'cards',id})),
  ...(leagueId?[{kind:'leagues',id:leagueId}]:[]),{kind:'audit',id:auditId}];
}
