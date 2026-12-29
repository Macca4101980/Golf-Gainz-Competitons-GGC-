import React from 'react';
import {scoreCard,formatResult,compareLeaderboardResults} from './scoring.js';
import {eclecticDayScorecards} from './competitionRoundCards.js';
import {maskLeaderboardCard} from './leaderboardVisibility.js';
import {publicVisibility} from './resultVisibility.js';
import {EclecticScorecardTable} from './EclecticResultScorecard.jsx';
import {visibleEclecticHoles} from './eclecticScorecardLayout.js';
export default function EclecticDayLeaderboard({competition:c,dayId,state,onOverall}){
 const format=c.eclecticScoring==='gross'?'gross-stroke':'stroke',day=c.roundSchedule?.find(d=>d.id===dayId),visibility=publicVisibility(c);
 const visibleHoles=result=>visibleEclecticHoles(result,visibility.visibleThrough,visibility.hiddenHoles);
 const rows=eclecticDayScorecards(c,dayId,state).map(card=>({card,result:scoreCard(maskLeaderboardCard(card,visibility.visibleThrough,visibility.hiddenHoles),{...c,format},state)})).filter(r=>r.result.player)
  .sort((a,b)=>compareLeaderboardResults(a.result,b.result,format));
 return <div className="ggcCompetitionDisplay"><div className="leader card"><h3>{day?.name||'Daily results'}{day?.cancelled?' · Cancelled':''}</h3><p>{c.eclecticScoring==='gross'?'Gross':'Nett'} round scores{visibility.provisional?' · Provisional':''}</p>
  {rows.length?rows.map(({card,result},i)=><details className="eclecticDayResult" key={card.id}><summary><strong>{i+1}</strong><span><b>{result.player.name}</b><small>{result.complete}/{visibleHoles(result).length} holes · {card.autoClosed?'Closed without submission':card.submitted?'Submitted':'In progress'}</small></span><b>{result.complete?formatResult(result,format):'Not started'}</b></summary>
   <EclecticScorecardTable holes={visibleHoles(result)} nett={format==='stroke'}/>
  </details>):<p>No scorecards to show for this day yet.</p>}
 </div><p className="muted">{day?.cancelled?'Cancelled day scores are retained for reference and do not contribute to the overall result.':'Daily scores contribute to the overall Eclectic. Prizes use the final combined best-hole scores.'}</p><button className="secondary" onClick={onOverall}>OVERALL ECLECTIC LEADERBOARD</button></div>;
}
