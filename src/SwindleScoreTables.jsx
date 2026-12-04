import React,{useState,useId} from 'react';
import {swindleWeekLabel} from './historicalSwindle.js';
export function SwindleStandings({tables,bestCount=8,state}){
 const [category,setCategory]=useState('overall'),rows=tables[category]||[],uid=useId();
 const categories=[['overall','Overall'],['front','Front 9'],['back','Back 9']];
 return <section className="card swindleStandings"><div className="swindleSectionHeading"><h3>Season standings</h3><span>Best {bestCount}</span></div>
 <div className="swindleScoreTabs" role="tablist" aria-label="Season standings">{categories.map(([key,label])=><button type="button" key={key} id={`${uid}-tab-${key}`} role="tab" aria-selected={category===key} aria-controls={`${uid}-panel`} tabIndex={category===key?0:-1} onKeyDown={e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();const n=e.key==='Home'?0:e.key==='End'?2:(categories.findIndex(([k])=>k===category)+(e.key==='ArrowRight'?1:2))%3;setCategory(categories[n][0]);e.currentTarget.parentElement.querySelectorAll('button')[n].focus()}} onClick={()=>setCategory(key)}>{label}</button>)}</div>
 <p className="swindleTableHelp">Best {bestCount} {category==='overall'?'round':category==='front'?'front-nine':'back-nine'} scores · counting scores shown below</p>
 <div id={`${uid}-panel`} role="tabpanel" aria-labelledby={`${uid}-tab-${category}`}>
 <div className="swindleStandingGrid swindleTableHead"><span>Pos</span><span>Golfer</span><span>Played</span><span>Pts</span></div>
 {rows.map(row=><div key={category+row.playerId} className="swindlePlayerResult"><div className="swindleStandingGrid swindleStandingRow"><span className="swindleRank">{row.played?row.position:'—'}</span><b className="swindleGolferName">{row.player?.name||state.players.find(p=>p.id===row.playerId)?.name||'Golfer'}</b><span className="swindlePlayed">{row.played}</span><strong className="swindlePoints">{row.total}</strong></div><p className="swindleCountingScores">{row.results.length?row.results.filter(r=>row.countingCompetitionIds.includes(r.competitionId)).map(r=>r[category]??r.value).join(' · '):'No recorded scores'}</p></div>)}
 </div></section>;
}
export function SwindleWeeklyScores({rows,state,awards=[]}){
 const awarded=(row,category)=>awards.some(a=>a.playerId===row.playerId&&a.category===category);
 const best=Object.fromEntries(['front','back'].map(category=>[category,Math.max(...rows.map(row=>row[category]).filter(value=>typeof value==='number'&&Number.isFinite(value)))]));
 const nineScore=(row,category)=>{const highest=typeof row[category]==='number'&&Number.isFinite(row[category])&&row[category]===best[category],winner=awarded(row,category);return <span className={highest||winner?'swindleAwardedScore':''}>{row[category]??'—'}{highest&&<small>BEST {category==='front'?'F9':'B9'}</small>}{winner&&<small>{category==='front'?'FRONT 9':'BACK 9'} WINNER</small>}</span>};
 const ordered=[...rows].sort((a,b)=>(b.overall??-1)-(a.overall??-1));
 return <div className="swindleWeeklyBoard"><div className="swindleWeekGrid swindleTableHead"><span>Pos</span><span>Golfer</span><span>F9</span><span>B9</span><span>Pts</span></div>{ordered.map(row=><React.Fragment key={row.playerId}><div className="swindleWeekGrid swindleWeekScore"><span className="swindleRank">{row.overall==null?'—':ordered.findIndex(r=>r.overall===row.overall)+1}</span><b className="swindleGolferName">{state.players.find(p=>p.id===row.playerId)?.name||'Golfer'}</b>{nineScore(row,'front')}{nineScore(row,'back')}<strong className="swindlePoints">{row.overall??'—'}</strong></div>{row.note&&<p className="swindleScoreNote">{state.players.find(p=>p.id===row.playerId)?.name}: {row.note}</p>}</React.Fragment>)}</div>;
}
