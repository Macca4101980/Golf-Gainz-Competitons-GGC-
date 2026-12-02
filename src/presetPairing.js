import {competitionRosterPlayers} from './competitionRoster.js';
/** Group membership makes a golfer available; assigning a pair enters only its golfers. */
export function presetPairCandidates(state,competition,group,pairs=[],league=null){
 const assigned=new Set(pairs.flatMap(pair=>pair.ids||[]));
 return competitionRosterPlayers(competition||{},state,{league,group}).filter(player=>!assigned.has(player.id));
}
export function presetPairEntries(entries=[],pairs=[]){return [...new Set([...entries,...pairs.flatMap(pair=>pair.ids||[])])]}
