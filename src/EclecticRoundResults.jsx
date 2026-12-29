import React from 'react';
import {Trophy} from 'lucide-react';
import CompetitionResultSection from './CompetitionResultSection.jsx';
import EclecticResultScorecard from './EclecticResultScorecard.jsx';
import {scoreCard,formatResult,compareLeaderboardResults} from './scoring.js';
import {maskLeaderboardCard} from './leaderboardVisibility.js';
import {publicVisibility} from './resultVisibility.js';
import {eclecticSourceRounds} from './eclectic.js';
import {eclecticDayScorecards} from './competitionRoundCards.js';
export default function EclecticRoundResults({competition:c,state}) {
 if(c.format!=='eclectic')return null;
 const visibility=publicVisibility(c);if(visibility.visibleThrough===0)return null;
 const cards=state.cards.filter(card=>card.compId===c.id),schedule=c.roundSchedule||[],format=c.eclecticScoring==='gross'?'gross-stroke':'stroke';
 const rounds=schedule.length?schedule:Array.from({length:Number(c.eclecticRounds)||3},(_,i)=>({id:`round-${i+1}`,name:`Round ${i+1}`}));
 return <CompetitionResultSection title="DAILY RESULTS" icon={Trophy} className="eclecticDailyResults">
  <p className="muted">Choose a day, then tap a golfer to view their scorecard.</p>
  {rounds.map((day,index)=>{
   const dayCards=schedule.length?eclecticDayScorecards(c,day.id,state):cards.flatMap(card=>{
    const source=eclecticSourceRounds(card).find(r=>r.round===index+1);return source?[{...card,gross:(source.gross||[]).map((g,i)=>i<visibility.visibleThrough&&!(visibility.hiddenHoles||[]).includes(i+1)?g:''),autoClosed:source.autoClosed}]:[];
   });
   const rows=dayCards.map(card=>({card,result:scoreCard(maskLeaderboardCard(card,visibility.visibleThrough,visibility.hiddenHoles),{...c,format},state)})).filter(row=>row.result.player).sort((a,b)=>compareLeaderboardResults(a.result,b.result,format));
   return <details key={day.id} className="eclecticDayDisclosure"><summary><span className="wlWeekNo">D{index+1}</span><span><b>{day.name}{day.cancelled?' · Cancelled':''}</b><small>{rows.length?`${rows.length} scorecard${rows.length===1?'':'s'}`:'No scorecards yet'}</small></span><strong aria-hidden="true">›</strong></summary>
    <div className="eclecticDayBody">{rows.length?rows.map(({card,result},i)=><EclecticResultScorecard key={card.id} result={result} position={i+1} scoreLabel={formatResult(result,format)} nett={format==='stroke'} visibleThrough={visibility.visibleThrough} hiddenHoles={visibility.hiddenHoles} subtitle={`${result.complete}/${result.holes.filter((h,n)=>h.active&&n<visibility.visibleThrough&&!(visibility.hiddenHoles||[]).includes(n+1)).length} holes${card.autoClosed?' · Closed without submission':''}${visibility.provisional?' · Provisional':''}`}/>):<p className="muted">No scorecards to show for this day yet.</p>}</div>
   </details>;
  })}
 </CompetitionResultSection>;
}
