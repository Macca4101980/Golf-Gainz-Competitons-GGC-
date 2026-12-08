// Mask every score-bearing source for a read-only leaderboard projection.
// Completed Eclectic rounds and shared team cards must obey the same release
// window as the current individual card. Never alter saved scores.
export function maskLeaderboardCard(card, through) {
 if(through>=18)return card;
 const mask=gross=>(gross||[]).map((value,i)=>i<through?value:'');
 return {...card,gross:mask(card.gross),...(card.flagResult?{flagResult:null}:{}),
  ...(card.eclecticRounds?{eclecticRounds:card.eclecticRounds.map(round=>({...round,gross:mask(round.gross)}))}:{})};
}

export function maskLeaderboardCompetition(c, through) {
 if(through>=18)return c;
 return {...c,roundGroups:(c.roundGroups||[]).map(group=>({...group,
  teamGross:(group.teamGross||[]).map((value,i)=>i<through?value:'')}))};
}
