import {seasonStandings,applySeasonProgression} from './seasonCompetition.js';
import {syncMatchplayCompetitionResult} from './matchplayCompetition.js';
import {buildMatchplayRecord,fixtureCompetitionPreset} from './matchplaySeriesModel.js';
import {expireKnockoutSeries,qualifyGroupStage,nextKnockoutLeg} from './matchplayTournament.js';
import {progressInterClub,isInterClubSeries} from './interClubCompetition.js';
import {publicVisibility} from './resultVisibility.js';
// Only builder-owned structures enter this worker. Established Winter Leagues
// and their cards, owner IDs, locked handicaps and results are never rewritten.
export function progressBuilderCompetitions(source,now=new Date()){
 let state=source;const at=now.toISOString();
 const seasons=(state.leagues||[]).filter(l=>l.seasonRules&&l.builderTemplateId&&!l.historicalSwindle);
 const ids=new Set(seasons.map(l=>l.id));
 const comps=state.comps.map(c=>ids.has(c.leagueId)&&!['draft','cancelled','deleted','completed'].includes(c.status)&&Number.isFinite(Date.parse(c.ends))&&Date.parse(c.ends)<=+now?{...c,status:'completed',updatedAt:at}:c);
 if(comps.some((c,i)=>c!==state.comps[i]))state={...state,comps};
 for(const record of seasons)state=applySeasonProgression(record,state);
 for(const season of seasons){
  const size=Number(season.seasonRules.matchplayPlayoffSize)||0,comps=state.comps.filter(c=>c.leagueId===season.id&&c.status!=='deleted'),eligible=comps.filter(c=>c.status!=='cancelled');
  if(!size||!eligible.length||comps.length<(season.targetCompetitions||1)||eligible.some(c=>c.status!=='completed'||publicVisibility(c,+now).provisional)||state.leagues.some(l=>l.sourceLeagueId===season.id))continue;
  if(seasonStandings(season,state,{now:+now}).rows.filter(r=>r.eligible).length<2)continue;
  const created=buildMatchplayRecord({id:`builder-playoff-${season.id}`,name:`${season.name} Playoff`,societyId:season.societyId,mode:'playoff',sourceLeague:season,playoffSize:size,createdBy:season.createdBy,createdAt:at,state});
  const latest=[...eligible].sort((a,b)=>(Date.parse(a.starts)||0)-(Date.parse(b.starts)||0)).at(-1);
  const record={...created,builderTemplateId:'season-matchplay-playoff',course:latest.course||season.course,tee:latest.tee||season.tee,courseSnapshot:latest.courseSnapshot};
  state={...state,leagues:[...state.leagues,record]};
 }
 for(const original of state.leagues.filter(l=>l.recordType==='matchplay-series'&&l.builderTemplateId)){
  const matches=state.comps.filter(c=>c.matchplaySeriesId===original.id&&['live','completed'].includes(c.status)&&!publicVisibility(c,+now).provisional).sort((a,b)=>(a.matchplayLeg||0)-(b.matchplayLeg||0));
  for(const c of matches){
   const cards=(c.entries||[]).map(id=>state.cards.find(card=>card.compId===c.id&&card.playerId===id&&card.submitted&&!card.deleted&&!card.mergedIntoCardId));
   if(!cards.length||cards.some(card=>!card?.submittedAt))continue;
   const stamp=cards.map(c=>c.submittedAt).sort().at(-1);
   const fixture=state.leagues.find(l=>l.id===original.id)?.matchplay.fixtures.find(f=>f.id===c.matchplayFixtureId);
   if(fixture?.expiresAt&&stamp>fixture.expiresAt)continue;
   state=syncMatchplayCompetitionResult(state,c,{completedAt:stamp,allowCorrection:true});
  }
  let record=state.leagues.find(l=>l.id===original.id);
  if(record.matchplay.type==='group-stage'&&record.matchplay.fixtures.length&&record.matchplay.fixtures.every(f=>f.status==='complete')){
   const knockout=qualifyGroupStage(record.matchplay,{id:`${record.matchplay.id}-knockout`,name:`${record.name} Knockout`,qualifiedAt:at});
   record={...record,matchplay:knockout,completedGroupStage:record.matchplay,structure:'group-stage-knockout',updatedAt:at};state={...state,leagues:state.leagues.map(l=>l.id===record.id?record:l)};
  }
  const timed=expireKnockoutSeries(record.matchplay,{at});
  if(timed!==record.matchplay){record={...record,matchplay:timed,updatedAt:at};state={...state,leagues:state.leagues.map(l=>l.id===record.id?record:l)}}
  if(!record.courseSnapshot)continue;
  for(const fixture of record.matchplay.fixtures){
   if(!['scheduled','live'].includes(fixture.status)||!fixture.entrantAId||!fixture.entrantBId||record.matchplay.qualificationStatus==='forecasted')continue;
   const leg=nextKnockoutLeg(record.matchplay,fixture);
   const existing=state.comps.find(c=>c.matchplaySeriesId===record.id&&c.matchplayFixtureId===fixture.id&&(c.matchplayLeg||null)===leg&&c.status!=='deleted');
   const preset=fixtureCompetitionPreset(record,fixture,state,leg);
   if(existing){
    if(JSON.stringify(existing.entries)!==JSON.stringify(preset.entries)&&!state.cards.some(card=>card.compId===existing.id&&(card.gross||[]).some(v=>v!==''&&v!=null))){state={...state,comps:state.comps.map(c=>c.id===existing.id?{...c,entries:preset.entries,pairs:preset.pairs,updatedAt:at}:c)}}
    continue;
   }
   const id=`builder-match-${fixture.id}${leg?`-leg-${leg}`:''}`;
   const comp={...preset,id,status:'live',createdBy:record.createdBy,starts:preset.starts||at,ends:preset.ends||fixture.expiresAt||new Date(+now+21*86400000).toISOString(),holesMode:leg?'18':record.holesMode||'18',fee:0,showLiveLeaderboard:true,invites:[],updatedAt:at};
   state={...state,comps:[...state.comps,comp]};
  }
 }
 for(const record of state.leagues.filter(isInterClubSeries))state=progressInterClub(state,record.id,now);
 return state;
}
