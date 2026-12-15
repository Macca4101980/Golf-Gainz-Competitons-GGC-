import React,{useMemo} from 'react';
import {Trophy} from 'lucide-react';
import TileLabel from './NavigationTile.jsx';
import {seasonStandings,seasonEventRows} from './seasonCompetition.js';

export default function SeasonResults({league,state}) {
 const table=useMemo(()=>seasonStandings(league,state),[league,state]);
 const units=table.rules.scoring==='aggregate-gross'?'gross':table.lowerWins?'net':'pts';
 return <div className="historicalLeagueResults ggcCompetitionDisplay">
  <div className="card"><h3>{league.name} STANDINGS</h3>
   <p>{table.bestCount?`Best ${table.bestCount} results count`:'All eligible results count'} · {table.lowerWins?'Lowest total leads':'Highest total leads'}</p>
   {table.rows.length?table.rows.map(row=><details key={row.playerId} className="wlWeekResult"><summary><strong>{row.eligible?row.position:'—'}</strong><span><b>{row.player.name}</b><small>Played {row.played}{!row.eligible?' · incomplete championship':''}</small></span><strong>{row.total} {units}</strong></summary>
    {row.results.map(result=><div className="leaderrow" key={result.competitionId}><span>{result.competitionName}</span><b>{result.value} {units}{row.countingCompetitionIds.includes(result.competitionId)?' ✓':' · dropped'}</b></div>)}
   </details>):<p>No eligible completed results yet.</p>}
  </div>
  {table.rows.some(row=>row.memberIds.length>1)&&table.playerRows.length>0&&<details className="card ggcSeasonSection"><summary><TileLabel icon={Trophy} title="INDIVIDUAL OOM"/></summary><div className="ggcResultSectionBody">{table.playerRows.map(row=><div className="leaderrow" key={row.playerId}><span>{row.player.name}</span><b>{row.total} pts</b></div>)}</div></details>}
  <details className="card ggcSeasonSection" open><summary><TileLabel icon={Trophy} title="EVENT RESULTS"/></summary><div className="ggcResultSectionBody">{table.events.map((competition,index)=>{
   const scheduled=state.comps.filter(c=>c.leagueId===league.id&&!['cancelled','deleted'].includes(c.status)).sort((a,b)=>(Date.parse(a.starts)||0)-(Date.parse(b.starts)||0)||a.id.localeCompare(b.id));
   const rows=seasonEventRows(league,competition,state,scheduled.findIndex(c=>c.id===competition.id),scheduled.length);
   return <details className="wlWeekResult" key={competition.id}><summary>{competition.name}</summary>{rows.map(row=><div className="leaderrow" key={row.playerId}><strong>{row.position}</strong><span>{row.player.name}</span><b>{row.value} {units}</b></div>)}</details>;
  })}</div></details>
 </div>;
}
