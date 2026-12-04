import {SwindleSection,SwindleHandicaps} from './SwindleSections.jsx';
import React,{useMemo} from 'react';
import {swindleStandings,swindleCompetitions} from './swindle.js';
import {swindleWeekLabel} from './historicalSwindle.js';
import {SwindleStandings,SwindleWeeklyScores} from './SwindleScoreTables.jsx';
export default function SwindleResults({league,state}){
 const result=useMemo(()=>swindleStandings(league,state),[league,state]);
 const name=id=>state.players.find(p=>p.id===id)?.name||'Golfer';
 return <div className="swindleArchive"><div className="swindleArchiveIntro"><div><span>SWINDLE SEASON</span><p>Best {result.rules.bestCount} scores count independently in each table</p></div></div><SwindleSection title="SEASON STANDINGS" open><SwindleStandings tables={result.tables} bestCount={result.rules.bestCount} state={state}/></SwindleSection><SwindleHandicaps league={league} state={state} history={result}/>
 <SwindleSection title="WEEKLY RESULTS">{result.events.map(event=><details className="swindleWeek" key={event.competition.id}><summary><span><b>{swindleWeekLabel(event.competition)}</b><small>{event.active?'Final':event.waitingForPrevious?'Waiting for earlier event':'Pending'}</small></span></summary>{event.active?<><SwindleWeeklyScores rows={event.rows} state={state} awards={event.awards}/><details className="swindleCountingWeeks"><summary>Handicap adjustments</summary>{event.rows.map(row=>{const adjustment=event.adjustments.find(a=>a.playerId===row.playerId);return <p key={row.playerId}>{name(row.playerId)} · played off {row.playingHandicap} · next adjustment {adjustment?.adjustment>0?'+':''}{adjustment?.adjustment||0}{row.guest?' (guest; no carryover)':''}</p>})}</details></>:<p className="swindleTableHelp">Waiting for final cards and any tie decisions.</p>}</details>)}</SwindleSection>
 <SwindleSection title="PLAYING GROUPS & NEAREST PIN">{swindleCompetitions(league,state).map(c=><details className="swindleWeek" key={c.id}><summary><span><b>{swindleWeekLabel(c)}</b></span></summary>{(c.swindleDraw||[]).map((g,i)=><p key={g.id}>Group {i+1}: {g.playerIds.map(name).join(', ')} · Captain: {name(g.captainId)} · {g.teeTime||'Tee time to book'}</p>)}<p className="swindleNearestPin">Nearest pin, hole {result.rules.nearestPinHole}: {c.swindleNearestPinId?name(c.swindleNearestPinId):'Not recorded'}</p></details>)}</SwindleSection></div>;
}
