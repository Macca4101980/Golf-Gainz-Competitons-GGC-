import React from 'react';
export default function EclecticResultScorecard({result,position,scoreLabel,subtitle,nett=false,visibleThrough=18}){
 const holes=result.holes.map((hole,i)=>({...hole,n:i+1})).filter(hole=>hole.active&&hole.n<=visibleThrough);
 return <details className="eclecticResultScorecard"><summary>
  <strong className="eclecticResultPosition">{position}</strong><span><b>{result.player.name}</b><small>{subtitle||`${result.complete}/${holes.length} holes`}</small></span><em>{result.complete?scoreLabel:'Not started'}</em><strong className="eclecticResultChevron" aria-hidden="true">›</strong>
 </summary><div className="tableScroll"><table><thead><tr><th>Hole</th>{holes.map(h=><th key={h.n}>{h.n}</th>)}</tr></thead><tbody>
  <tr><th>Gross</th>{holes.map(h=><td key={h.n}>{h.noReturn?'N/R':h.gross||'—'}</td>)}</tr>
  {nett&&<tr><th>Nett</th>{holes.map(h=><td key={h.n}>{h.noReturn?'N/R':h.gross?h.net:'—'}</td>)}</tr>}
 </tbody></table></div></details>;
}
