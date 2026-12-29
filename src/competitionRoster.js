import {isSwindle} from './swindleRules.js';
import {isPairCompetition} from './pairing.js';
import {GROUP_FORMAT_RULES} from './groupScoring.js';
const unique=ids=>[...new Set((ids||[]).filter(Boolean))];
export const hasRoundActivity=(c,state)=>!!c&&((state.cards||[]).some(card=>card.compId===c.id&&(card.submitted||(card.gross||[]).some(v=>v!==''&&v!=null)))||(c.roundGroups||[]).some(g=>g.startedAt||g.submitted||(g.teamGross||[]).some(v=>v!==''&&v!=null)));
export const minimumCompetitionTeamSize=format=>format==='irish-fourball'?4:['best3','cha-cha-cha','florida'].includes(format)?3:2;
export const competitionLeagueTeams=league=>(league?.teams?.length?league.teams:league?.batchPairs?.length?league.batchPairs:league?.roundGroups||[]).map(team=>({...team,ids:unique(team.memberIds||team.ids||team.playerIds)}));
export function competitionRosterPolicy(c,state,{league:providedLeague,group:providedGroup}={}){
 const league=providedLeague===undefined?(state.leagues||[]).find(l=>l.id===c.leagueId):providedLeague;
 const group=providedGroup||state.societies?.find(g=>g.id===c.societyId);
 const fixture=!!(c.matchplaySeriesId||c.teamEventId||c.interClubSeriesId);
 const sourceMissing=!!c.leagueId&&!league;
 const inherited=competitionLeagueTeams(league),fixedLeague=!!inherited.length;
 const restricted=fixture||!!c.leagueId||!!league||!!c.seasonQualification;
 const eligible=isSwindle(league)?unique(c.swindlePlayerIds||league.memberIds):unique(fixture||c.seasonQualification||sourceMissing?c.entries:league?league.memberIds:[...(group?.members||[]),...(group?.admins||[]),group?.ownerId,...(c.entries||[])]);
 const eligibleIds=new Set(eligible),started=hasRoundActivity(c,state);
 const qualified=team=>team.ids.every(id=>eligibleIds.has(id));
 const leagueUnits=inherited.filter(qualified);
 const preserve=fixture||started||sourceMissing;
 const pairs=fixture||fixedLeague||sourceMissing?(preserve&&c.pairs?.length?c.pairs:leagueUnits.map(team=>({...team,ids:[...team.ids]}))):c.pairs||[];
 const configuredGroups=fixedLeague&&GROUP_FORMAT_RULES[c.format]&&!isPairCompetition(c.format)
  ? leagueUnits.map(team=>{const saved=c.roundGroups?.find(g=>g.id===team.id);return {...team,...saved,playerIds:started&&saved?saved.playerIds:team.ids,preset:true}})
  :c.roundGroups||[];
 return {league,group,fixture,fixedLeague,readOnly:fixture||fixedLeague||sourceMissing,source:fixture?'fixture':fixedLeague||sourceMissing?'league':null,eligibleIds:eligible,restricted,started,pairs,roundGroups:configuredGroups,units:leagueUnits};
}
export function competitionRosterPlayers(c,state,options){const policy=competitionRosterPolicy(c,state,options),ids=new Set(policy.eligibleIds);return (state.players||[]).filter(p=>ids.has(p.id)&&!p.deleted&&!p.mergedInto)}
export function validateRosterTeams(teams,eligibleIds,{pair=false,format='',scrambleGhostEnabled=false}={}){
 const eligible=new Set(eligibleIds),used=new Set();
 for(const team of teams){const ids=team.ids||team.playerIds||[];const solo=pair&&format==='pairs-scramble'&&scrambleGhostEnabled&&ids.length===1&&team.ghostGolfer===true;if((pair&&ids.length!==2&&!solo)||(!pair&&(ids.length<minimumCompetitionTeamSize(format)||ids.length>4)))throw Error(pair?'Each pair needs two golfers.':`Each team needs ${minimumCompetitionTeamSize(format)}–4 golfers.`);
  for(const id of ids){if(!eligible.has(id))throw Error('Choose eligible golfers from this group or competition.');if(used.has(id))throw Error('A golfer can only belong to one team.');used.add(id)}
 }
}
export function competitionCreationRoster(c,state,{league,group,entries=c.entries||[],pairs=c.pairs||[],roundGroups=c.roundGroups||[],pairingMode=c.pairingMode||'on-day',format=c.format}={}){
 const target={...c,format},policy=competitionRosterPolicy(target,state,{league,group});
 const eligible=new Set(policy.eligibleIds),pair=isPairCompetition(format),team=!!GROUP_FORMAT_RULES[format]&&!pair;
 if(policy.readOnly){
  if(policy.fixedLeague&&!policy.started&&policy.units.length&&(pair||team))validateRosterTeams(policy.units,policy.eligibleIds,{pair,format,scrambleGhostEnabled:target.scrambleGhostEnabled});
  return {entries:policy.fixture||c.seasonQualification||policy.started?unique(c.entries):unique(policy.eligibleIds),pairs:policy.pairs,roundGroups:policy.roundGroups,pairingMode:'preset'};
 }
 const selected=unique(entries);if(selected.some(id=>!eligible.has(id)))throw Error('Choose eligible golfers from this group or competition.');
 const finalPairs=pair?pairs:[],finalGroups=team?roundGroups:c.roundGroups||[];
 if(pair)validateRosterTeams(finalPairs,policy.eligibleIds,{pair:true,format,scrambleGhostEnabled:target.scrambleGhostEnabled});
 if(team)validateRosterTeams(finalGroups,policy.eligibleIds,{format});
 const assigned=pair?finalPairs.flatMap(p=>p.ids||[]):team?finalGroups.flatMap(g=>g.playerIds||[]):[];
 const retained=unique([...selected,...assigned]);
 if(policy.started){
  const original=(state.comps||[]).find(comp=>comp.id===c.id)||c;
  if(JSON.stringify(original.pairs||[])!==JSON.stringify(finalPairs)||JSON.stringify(original.roundGroups||[])!==JSON.stringify(finalGroups)||unique(original.entries).some(id=>!retained.includes(id)))throw Error('This round has started. Keep its golfers and teams unchanged.');
 }
 return {entries:retained,pairs:finalPairs,roundGroups:finalGroups,pairingMode};
}
export function competitionPlayingRosterError(c,state,ids){
 const policy=competitionRosterPolicy(c,state),eligible=new Set(policy.eligibleIds);
 if(ids.some(id=>!eligible.has(id)))return 'Choose only eligible golfers assigned to this competition.';
 const shared=isPairCompetition(c.format)&&!!GROUP_FORMAT_RULES[c.format],team=!!GROUP_FORMAT_RULES[c.format]&&!shared;
 if(shared&&(policy.readOnly||c.pairingMode==='preset')&&!policy.pairs.some(p=>p.ids?.length===ids.length&&ids.every(id=>p.ids.includes(id))))return 'Use the pair assigned by the organiser.';
 if(team&&(policy.readOnly||c.pairingMode==='preset')&&policy.roundGroups.length&&!policy.roundGroups.some(g=>g.playerIds?.length===ids.length&&ids.every(id=>g.playerIds.includes(id))))return 'Use the team assigned by the organiser.';
 return null;
}
export function configuredCompetitionTeams(c,state){
 const policy=competitionRosterPolicy(c,state);
 if(!(policy.readOnly||c.pairingMode==='preset'))return [];
 return isPairCompetition(c.format)?policy.pairs.map(p=>({...p,playerIds:p.ids})):policy.roundGroups;
}

export function restartedCompetitionGroups(c,state,groupId){
 const policy=competitionRosterPolicy(c,state);
 return (c.roundGroups||[]).flatMap(g=>g.id!==groupId?[g]:(policy.readOnly||c.pairingMode==='preset')?[{id:g.id,name:g.name,playerIds:[...g.playerIds],preset:true,...(Object.hasOwn(g,'ghostGolfer')?{ghostGolfer:g.ghostGolfer}:{})}]:[]);
}
