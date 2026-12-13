import{matchPlayResult}from'./advancedScoring.js';
import{fourballMatchResult}from'./scoring.js';
import{correctFixtureResult,fixtureResultFromMatchplay,nextKnockoutLeg,recordFixtureResult,recordKnockoutLeg}from'./matchplayTournament.js';

function fourballFixtureResult(match,entrantAId,entrantBId){
 let holesWonA=0,holesWonB=0;
 for(const hole of match?.holes||[]){if(hole.a<hole.b)holesWonA++;else if(hole.b<hole.a)holesWonB++;}
 return{holesWonA,holesWonB,holesPlayed:match?.holes?.length||0,winnerId:match?.up>0?entrantAId:match?.up<0?entrantBId:null};
}

export function syncMatchplayCompetitionResult(state,competition,{completedAt=new Date().toISOString(),allowCorrection=false}={}){
 if(!competition?.matchplaySeriesId||!competition?.matchplayFixtureId)return state;
 const index=(state.leagues||[]).findIndex(item=>item.id===competition.matchplaySeriesId&&item.recordType==='matchplay-series'&&item.matchplay);
 if(index<0)return state;
 const record=state.leagues[index],series=record.matchplay,fixture=series.fixtures.find(item=>item.id===competition.matchplayFixtureId);
 if(!fixture||!['scheduled','live',...(allowCorrection?['complete']:[])].includes(fixture.status))return state;
 const leg = competition.matchplayLeg || null;
 if (nextKnockoutLeg(series, fixture) !== leg || (leg && competition.holesMode && competition.holesMode !== (competition.courseSnapshot?.tee?.holes?.length===9?"front9":"18"))) return state;
 let result=null;
 if(['4bbb-match','fourball-match'].includes(competition.format)){
  const pairs=competition.pairs||[];
  if(pairs.length!==2)return state;
  const match=fourballMatchResult(pairs[0],pairs[1],competition,state);
  if(!match?.decided)return state;
  result=fourballFixtureResult(match,fixture.entrantAId,fixture.entrantBId);
 }else{
  const scoringState = leg ? {...state, cards: [...state.cards].sort((a,b) =>
    competition.entries.indexOf(a.playerId) - competition.entries.indexOf(b.playerId))} : state;
  const match=matchPlayResult(competition,scoringState,{stopWhenDecided:false});
  if(!match?.complete)return state;
  result=fixtureResultFromMatchplay(match,fixture.entrantAId,fixture.entrantBId);
 }
 const startedFixtureIds=(state.comps||[]).filter(c=>c.matchplaySeriesId===record.id&&((state.cards||[]).some(card=>card.compId===c.id&&(card.gross||[]).some(v=>v!==''&&v!=null))||(c.roundGroups||[]).some(g=>(g.teamGross||[]).some(v=>v!==''&&v!=null)))).map(c=>c.matchplayFixtureId);
 const matchplay=fixture.status==='complete'&&!leg?correctFixtureResult(series,fixture.id,{...result,completedAt},{startedFixtureIds}):leg
  ?recordKnockoutLeg(series,fixture.id,leg,{...result,completedAt})
  :recordFixtureResult(series,fixture.id,{...result,completedAt});
 if(matchplay===series)return state;
 const leagues=[...state.leagues];
 leagues[index]={...record,matchplay,updatedAt:completedAt};
 return{...state,leagues};
}
