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
 return {...c,roundGroups:(c.roundGroups||[]).map(group=>({...group,
  teamGross:(group.teamGross||[]).map((value,i)=>i<through&&!hiddenHoles.includes(i+1)?value:'')}))};
}

// A read-only view for every leaderboard, separate from the editable card.
export function projectLeaderboard(c,state,through,hiddenHoles=[]){
 return {competition:maskLeaderboardCompetition(c,through,hiddenHoles),state:through>=18&&!hiddenHoles.length?state:{...state,cards:(state.cards||[]).map(card=>card.compId===c.id?maskLeaderboardCard(card,through,hiddenHoles):card)}};
}


// Only leaderboard readers opt into non-contiguous scramble masking. Legacy
// readers retain their conservative visibleThroughHole cutoff.
export function leaderboardHoleVisibility(c,now=Date.now()){
 const visibility=publicVisibility(c,now),hidden=c?.resultsEmbargo?.hiddenHoles;
 if(visibility.provisional&&visibility.visibleThrough>0&&['scramble','scramble-standard','pairs-scramble','florida'].includes(c.format)&&Array.isArray(hidden)&&hidden.length&&hidden.every(h=>Number.isInteger(h)&&h>=1&&h<=18))
  return {...visibility,visibleThrough:18,hiddenHoles:[...new Set(hidden)].sort((a,b)=>a-b)};
 return visibility;
}
