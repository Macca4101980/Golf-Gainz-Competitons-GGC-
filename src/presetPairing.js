/** Group membership makes a golfer available; assigning a pair enters only its golfers. */
export function presetPairCandidates(state,competition,group,pairs=[],league=null){
 const fixture=competition?.matchplaySeriesId||competition?.teamEventId||competition?.interClubSeriesId;
 const ids=new Set(fixture?competition.entries||[]:league
  ? competition?.seasonQualification ? competition.entries||[] : [...(competition?.entries||[]),...(league.memberIds||[])]
  : [...(competition?.entries||[]),...(group?.members||[]),...(group?.ownerId?[group.ownerId]:[]),...(group?.admins||[])]);
 const assigned=new Set(pairs.flatMap(pair=>pair.ids||[]));
 return (state.players||[]).filter(player=>ids.has(player.id)&&!assigned.has(player.id)&&!player.deleted&&!player.mergedInto);
}
export function presetPairEntries(entries=[],pairs=[]){return [...new Set([...entries,...pairs.flatMap(pair=>pair.ids||[])])]}
