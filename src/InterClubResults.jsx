import EventRoundSchedule from './EventRoundSchedule.jsx';
import React from 'react';
import {roundRobinStandings,knockoutRoundLabel} from './matchplayTournament.js';
export default function InterClubResults({record,state,isAdmin,onManage,onPlayoff,setState,me}){
 const series=record.matchplay;
 return <div className="card ggcCompetitionDisplay"><h3>{record.name}</h3><EventRoundSchedule record={record} state={state} setState={setState} me={me}/><p>{record.teams.length} clubs · {series.type==='round-robin'?'League table':'Knockout cup'} · six Four-Ball matches per fixture · aggregate holes up</p>
 {series.type==='round-robin'&&<div className="tableScroll"><table><thead><tr><th>Club</th><th>P</th><th>W</th><th>D</th><th>L</th><th>Holes +/−</th><th>Points</th></tr></thead><tbody>{roundRobinStandings(series).map(r=><tr key={r.entrantId}><td>{r.name}</td><td>{r.played}</td><td>{r.won}</td><td>{r.drawn}</td><td>{r.lost}</td><td>{r.holeDifference}</td><td>{r.points}</td></tr>)}</tbody></table></div>}
 {series.resultReview&&<p className="autherror" role="alert">{series.resultReview.message}</p>}
 {series.championId&&<p><b>Winner: {record.teams.find(t=>t.id===series.championId)?.name}</b></p>}
 {series.fixtures.map(f=>{const event=state.leagues.find(l=>l.id===record.eventByFixture[f.id]);return <div className="card" key={f.id}><small>{series.type==='knockout'?knockoutRoundLabel(series,f.round):`Round ${f.round}`}</small><p>{record.teams.find(t=>t.id===f.entrantAId)?.name||'Awaiting qualifier'} v {record.teams.find(t=>t.id===f.entrantBId)?.name||'Awaiting qualifier'}</p><b>{f.status==='complete'?(f.draw?'Draw':`${record.teams.find(t=>t.id===f.winnerId)?.name} win`):f.status==='sudden-death'?'Aggregate tied: playoff required':f.status==='bye'?'Bye':f.status}</b>{event&&isAdmin&&<button className="secondary" onClick={()=>onManage(event)}>MANAGE FIXTURE & LINE-UPS</button>}{isAdmin&&f.status==='sudden-death'&&[f.entrantAId,f.entrantBId].map(id=><button className="secondary" key={id} onClick={()=>{if(confirm('Confirm the played playoff winner?'))onPlayoff(f.id,id)}}>{record.teams.find(t=>t.id===id)?.name} WON PLAYOFF</button>)}</div>})}</div>;
}
