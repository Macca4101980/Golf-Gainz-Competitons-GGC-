import React from 'react';
import {scoreCard,formatResult,compareLeaderboardResults} from './scoring.js';
import {eclecticDayScorecards} from './competitionRoundCards.js';
import {publicVisibility} from './resultVisibility.js';
export default function EclecticDayLeaderboard({competition:c,dayId,state,onOverall}){
 const format=c.eclecticScoring==='gross'?'gross-stroke':'stroke',day=c.roundSchedule?.find(d=>d.id===dayId),visibility=publicVisibility(c);
 const visibleHoles=result=>result.holes.map((hole,i)=>({...hole,n:i+1})).filter(hole=>hole.active&&hole.n<=visibility.visibleThrough);
 const rows=eclecticDayScorecards(c,dayId,state).map(card=>({card,result:scoreCard(card,{...c,format},state)})).filter(r=>r.result.player)
  .sort((a,b)=>compareLeaderboardResults(a.result,b.result,format));
 return <div className="ggcCompetitionDisplay"><div className="leader card"><h3>{day?.name||'Daily results'}</h3><p>{c.eclecticScoring==='gross'?'Gross':'Nett'} round scores{visibility.provisional?' · Provisional':''}</p>
  {rows.length?rows.map(({card,result},i)=><details className="eclecticDayResult" key={card.id}><summary><strong>{i+1}</strong><span><b>{result.player.name}</b><small>{result.complete}/{visibleHoles(result).length} holes · {card.autoClosed?'Closed without submission':card.submitted?'Submitted':'In progress'}</small></span><b>{result.complete?formatResult(result,format):'Not started'}</b></summary>
   <div className="tableScroll"><table><thead><tr><th>Hole</th>{visibleHoles(result).map((h,n)=><th key={n}>{h.n}</th>)}</tr></thead><tbody><tr><th>Gross</th>{visibleHoles(result).map((h,n)=><td key={n}>{h.noReturn?'N/R':h.gross||'—'}</td>)}</tr>{format==='stroke'&&<tr><th>Nett</th>{visibleHoles(result).map((h,n)=><td key={n}>{h.noReturn?'N/R':h.gross?h.net:'—'}</td>)}</tr>}</tbody></table></div>
  </details>):<p>No scorecards to show for this day yet.</p>}
 </div><p className="muted">Daily scores contribute to the overall Eclectic. Prizes use the final combined best-hole scores.</p><button className="secondary" onClick={onOverall}>OVERALL ECLECTIC LEADERBOARD</button></div>;
}
