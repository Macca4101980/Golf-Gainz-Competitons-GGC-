import React,{useMemo} from 'react';
import {seasonStandings,seasonEventRows} from './seasonCompetition.js';

export default function SeasonResults({league,state}) {
 const table=useMemo(()=>seasonStandings(league,state),[league,state]);
 const units=table.rules.scoring==='aggregate-gross'?'gross':table.lowerWins?'net':'pts';
 return <div className="historicalLeagueResults">
  <div className="card"><h3>{league.name} STANDINGS</h3>
   <p>{table.bestCount?`Best ${table.bestCount} results count`:'All eligible results count'} · {table.lowerWins?'Lowest total leads':'Highest total leads'}</p>
   {table.rows.length?table.rows.map(row=><details key={row.playerId} className="wlWeekResult"><summary><strong>{row.eligible?row.position:'—'}</strong><span><b>{row.player.name}</b><small>Played {row.played}{!row.eligible?' · incomplete championship':''}</small></span><strong>{row.total} {units}</strong></summary>
    {row.results.map(result=><div className="leaderrow" key={result.competitionId}><span>{result.competitionName}</span><b>{result.value} {units}{row.countingCompetitionIds.includes(result.competitionId)?' ✓':' · dropped'}</b></div>)}
   </details>):<p>No eligible completed results yet.</p>}
  </div>
  {table.rows.some(row=>row.memberIds.length>1)&&table.playerRows.length>0&&<details className="card"><summary>INDIVIDUAL OOM</summary>{table.playerRows.map(row=><div className="leaderrow" key={row.playerId}><span>{row.player.name}</span><b>{row.total} pts</b></div>)}</details>}
  <details className="card" open><summary>EVENT RESULTS</summary>{table.events.map((competition,index)=>{
   const rows=seasonEventRows(league,competition,state,index,Math.max(table.events.length,league.targetCompetitions||0));
   return <details className="wlWeekResult" key={competition.id}><summary>{competition.name}</summary>{rows.map(row=><div className="leaderrow" key={row.playerId}><strong>{row.position}</strong><span>{row.player.name}</span><b>{row.value} {units}</b></div>)}</details>;
  })}</details>
 </div>;
}
