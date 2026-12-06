import CountingRoundsToggle,{useCountingView} from './CountingRoundsToggle.jsx';
import {SwindleSection,SwindleHandicaps} from './SwindleSections.jsx';
import React from 'react';
import {Share2,ChevronDown} from 'lucide-react';
import {historicalSwindleTables,historicalSwindleRows,historicalSwindlePrizeDisplay,swindleWeekLabel} from './historicalSwindle.js';
import {SwindleStandings,SwindleWeeklyScores} from './SwindleScoreTables.jsx';
export function HistoricalSwindleWeek({c,state,embedded=false}){
 const prizes=historicalSwindlePrizeDisplay(c);
 return <div className={embedded?'swindleWeekBody':'card swindleArchive'}>{!embedded&&<h3>{swindleWeekLabel(c)}</h3>}<SwindleWeeklyScores rows={historicalSwindleRows(c)} state={state} awards={prizes.awards}/>{prizes.pending.length>0&&<p className="swindleTableHelp">Prize highlights awaiting a {prizes.pending[0]} tie decision. Historical hole-by-hole countback was not supplied.</p>}{c.historicalSwindle?.nearestPinWinners?.length>0&&<p className="swindleNearestPin"><b>Nearest pin</b> {c.historicalSwindle.nearestPinWinners.map(w=>(state.players.find(p=>p.id===w.playerId)?.name||'Golfer')+(w.count>1?` ×${w.count}`:'')).join(', ')}</p>}</div>;
}
export default function HistoricalSwindleResults({league,state,onShare}){
 const countingView=useCountingView(league,state);
 const data=historicalSwindleTables(countingView.league,state);
 return <div className="swindleArchive"><div className="swindleArchiveIntro"><div><span>2025 SEASON</span><p>{data.competitions.length} events · {league.memberIds.length} golfers</p></div>{onShare&&<button type="button" className="secondary swindleShareIcon" aria-label="Share season results" onClick={()=>onShare(league,'league')}><Share2 size={19}/></button>}</div>
 <SwindleSection title="SEASON STANDINGS" open><CountingRoundsToggle view={countingView}/><SwindleStandings tables={data.tables} bestCount={data.bestCount} allRounds={countingView.all||!countingView.hasChoice} state={state}/></SwindleSection>
 <SwindleSection title="WEEKLY RESULTS">{data.competitions.map(c=><details key={c.id} className="swindleWeek"><summary><span><b>{swindleWeekLabel(c)}</b><small>{new Date(c.starts).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'})}</small></span><span className="swindleWeekActions">{onShare&&<button type="button" className="secondary swindleShareIcon" aria-label={`Share ${swindleWeekLabel(c)} results`} onClick={e=>{e.preventDefault();e.stopPropagation();onShare(c,'competition')}}><Share2 size={18}/></button>}<ChevronDown size={18} className="swindleWeekChevron"/></span></summary><HistoricalSwindleWeek c={c} state={state} embedded/></details>)}</SwindleSection>
 <SwindleHandicaps league={league} state={state} archived/><p className="swindleArchiveFootnote">Imported front and back scores. Prize highlights pass down one prize per golfer; recorded winnings help identify tied recipients. Original hole-by-hole countback was not supplied. A dash means the score wasn’t recorded.</p></div>;
}
