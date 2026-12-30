import {publicVisibility} from './resultVisibility.js';
// Mask every score-bearing source for a read-only leaderboard projection.
// Completed Eclectic rounds and shared team cards must obey the same release
// window as the current individual card. Never alter saved scores.
export function maskLeaderboardCard(card, through, hiddenHoles=[]) {
 if(through>=18&&!hiddenHoles.length)return card;
 const mask=gross=>(gross||[]).map((value,i)=>i<through&&!hiddenHoles.includes(i+1)?value:'');
 return {...card,gross:mask(card.gross),...(card.flagResult?{flagResult:null}:{}),
  ...(card.eclecticRounds?{eclecticRounds:card.eclecticRounds.map(round=>({...round,gross:mask(round.gross)}))}:{})};
}

export function maskLeaderboardCompetition(c, through, hiddenHoles=[]) {
 if(through>=18&&!hiddenHoles.length)return c;
 return {...c,...(c.competitionRulesVersion===2&&hiddenHoles.length?{projectedHiddenHoles:hiddenHoles}:{}),roundGroups:(c.roundGroups||[]).map(group=>({...group,
  teamGross:(group.teamGross||[]).map((value,i)=>i<through&&!hiddenHoles.includes(i+1)?value:''),
  ...(group.selectedDrivePlayerIds?{selectedDrivePlayerIds:group.selectedDrivePlayerIds.map((value,i)=>i<through&&!hiddenHoles.includes(i+1)?value:'')}:{})}))};
}

// A read-only view for every leaderboard, separate from the editable card.
export function projectLeaderboard(c,state,through,hiddenHoles=[]){
 return {competition:maskLeaderboardCompetition(c,through,hiddenHoles),state:through>=18&&!hiddenHoles.length?state:{...state,cards:(state.cards||[]).map(card=>card.compId===c.id?maskLeaderboardCard(card,through,hiddenHoles):card)}};
}


// Every reader now uses the same visibility rules.
export const leaderboardHoleVisibility=publicVisibility;
