import React from 'react';
import {Share2,ChevronDown} from 'lucide-react';
import {historicalSwindleTables,historicalSwindleRows,swindleWeekLabel} from './historicalSwindle.js';
import {SwindleStandings,SwindleWeeklyScores} from './SwindleScoreTables.jsx';
export function HistoricalSwindleWeek({c,state,embedded=false}){
 return <div className={embedded?'swindleWeekBody':'card swindleArchive'}>{!embedded&&<h3>{swindleWeekLabel(c)}</h3>}<SwindleWeeklyScores rows={historicalSwindleRows(c)} state={state} awards={c.historicalSwindle?.awards||[]}/>{c.historicalSwindle?.nearestPinWinners?.length>0&&<p className="swindleNearestPin"><b>Nearest pin</b> {c.historicalSwindle.nearestPinWinners.map(w=>(state.players.find(p=>p.id===w.playerId)?.name||'Golfer')+(w.count>1?` ×${w.count}`:'')).join(', ')}</p>}</div>;
}
export default function HistoricalSwindleResults({league,state,onShare}){
 const data=historicalSwindleTables(league,state);
 return <div className="swindleArchive"><div className="swindleArchiveIntro"><div><span>2025 SEASON</span><p>{data.competitions.length} events · {league.memberIds.length} golfers</p></div>{onShare&&<button type="button" className="secondary swindleShareIcon" aria-label="Share season results" onClick={()=>onShare(league,'league')}><Share2 size={19}/></button>}</div>
 <SwindleStandings tables={data.tables} bestCount={data.bestCount} state={state}/>
 <section className="card swindleWeeks"><div className="swindleSectionHeading"><h3>Weekly results</h3><span>{data.competitions.length} weeks</span></div>{data.competitions.map(c=><details key={c.id} className="swindleWeek"><summary><span><b>{swindleWeekLabel(c)}</b><small>{new Date(c.starts).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'})}</small></span><span className="swindleWeekActions">{onShare&&<button type="button" className="secondary swindleShareIcon" aria-label={`Share ${swindleWeekLabel(c)} results`} onClick={e=>{e.preventDefault();e.stopPropagation();onShare(c,'competition')}}><Share2 size={18}/></button>}<ChevronDown size={18} className="swindleWeekChevron"/></span></summary><HistoricalSwindleWeek c={c} state={state} embedded/></details>)}</section>
 <p className="swindleArchiveFootnote">Imported front and back scores. A dash means the score wasn’t recorded.</p></div>;
}
