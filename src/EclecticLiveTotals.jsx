import React from 'react';
import {eclecticPreviewTotals} from './eclecticLiveTotals.js';

export function EclecticLiveTotals({competition,state,cards}){
 return ['daily','overall'].map(key=><React.Fragment key={key}>
  <div className="roundTotalLabel full"><b>{key==='daily'?'TODAY':'OVERALL'}</b><small>Gross (nett)</small></div>
  {cards.map((card,i)=>{
   const result=eclecticPreviewTotals(card,competition,state)[key];
   return <div className="roundTotalCell full eclecticLiveTotal" key={card?.id||i}><strong>{result.complete?(result.noReturn?'N/R':result.gross+' ('+result.net+')'):'—'}</strong><small>{result.complete}/{result.total} holes{key==='overall'?' · live preview':''}</small></div>;
  })}
 </React.Fragment>);
}
