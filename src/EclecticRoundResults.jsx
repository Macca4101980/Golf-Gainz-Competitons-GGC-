import React from 'react';
import {scoreCard,formatResult} from './scoring.js';
import {publicVisibility} from './resultVisibility.js';
import {eclecticSourceRounds} from './eclectic.js';
export default function EclecticRoundResults({competition:c,state}) {
 if(c.format!=='eclectic')return null;
 const visibility=publicVisibility(c);if(visibility.visibleThrough===0)return null;
 const cards=state.cards.filter(card=>card.compId===c.id),schedule=c.roundSchedule||[];
 const rounds=schedule.length?schedule:Array.from({length:Number(c.eclecticRounds)||3},(_,i)=>({id:`round-${i+1}`,name:`Round ${i+1}`}));
 return <details className="card"><summary>DAILY SCORECARDS</summary>{rounds.map((day,index)=><details key={day.id}><summary>{day.name}</summary>{cards.map(card=>{
  const source=eclecticSourceRounds(card).find(r=>schedule.length?r.scheduleId===day.id||card.eclecticDayId===day.id&&r.gross===card.gross:r.round===index+1);
  if(!source)return null;
  const gross=(source.gross||[]).map((g,i)=>i<visibility.visibleThrough?g:'');
  const result=scoreCard({...card,gross},{...c,format:c.eclecticScoring==='gross'?'gross-stroke':'stroke'},state);
  return <details className="card" key={card.id}><summary>{result.player?.name||'Golfer'} · {formatResult(result,c.eclecticScoring==='gross'?'gross-stroke':'stroke')}{source.autoClosed?' · Closed without submission':''}{visibility.provisional?' · Provisional':''}</summary><div className="tableScroll"><table><thead><tr><th>Hole</th>{gross.map((_,i)=>i<visibility.visibleThrough?<th key={i}>{i+1}</th>:null)}</tr></thead><tbody><tr><th>Gross</th>{gross.map((g,i)=>i<visibility.visibleThrough?<td key={i}>{g===''?'—':g===0?'N/R':g}</td>:null)}</tr></tbody></table></div></details>;
 })}</details>)}</details>;
}
