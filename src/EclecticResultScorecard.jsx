import React from 'react';
import {visibleEclecticHoles,eclecticScorecardNines} from './eclecticScorecardLayout.js';

export function EclecticScorecardTable({holes,nett=false}){
 return <div className="eclecticScorecardTables">{eclecticScorecardNines(holes).map(({label,holes:nine})=>
  <table key={label} aria-label={label}><thead><tr><th scope="col">Hole</th>{nine.map(h=><th scope="col" key={h.n}>{h.n}</th>)}</tr></thead><tbody>
   <tr><th scope="row">Gross</th>{nine.map(h=><td key={h.n}>{h.noReturn?'N/R':h.gross||'—'}</td>)}</tr>
   {nett&&<tr><th scope="row">Nett</th>{nine.map(h=><td key={h.n}>{h.noReturn?'N/R':h.gross?h.net:'—'}</td>)}</tr>}
  </tbody></table>)}</div>;
}

export default function EclecticResultScorecard({result,position,scoreLabel,subtitle,nett=false,visibleThrough=18,hiddenHoles=[]}){
 const holes=visibleEclecticHoles(result,visibleThrough,hiddenHoles);
 return <details className="eclecticResultScorecard"><summary>
  <strong className="eclecticResultPosition">{position}</strong><span><b>{result.player.name}</b><small>{subtitle||`${result.complete}/${holes.length} holes`}</small></span><em>{result.complete?scoreLabel:'Not started'}</em><strong className="eclecticResultChevron" aria-hidden="true">›</strong>
 </summary><EclecticScorecardTable holes={holes} nett={nett}/></details>;
}
