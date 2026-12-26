import {swindleRules,validateSwindleRules} from './swindleRules.js';
export const SWINDLE_MONEY_FIELDS=['entryPence','firstEntryPence','runningCostPence','seasonPence','holeInOnePence','joiningPence','charityPence','blobPence','overallPercent','frontPercent','backPercent'];
export function swindleFinancialRules(league,c={}){
 const r={...swindleRules(league),...league.swindleMoneyDefaults,...c.swindleMoneyRules};
 return Object.fromEntries(SWINDLE_MONEY_FIELDS.map(key=>[key,r[key]]));
}
export function saveSwindleMoneyDefaults(state,leagueId,values){
 const league=state.leagues.find(l=>l.id===leagueId);
 const next=swindleFinancialRules({...league,swindleMoneyDefaults:values});
 validateSwindleRules({...swindleRules(league),...next});
 // Freeze played/final events before changing future defaults.
 const comps=state.comps.map(c=>c.leagueId===leagueId&&!c.historicalSwindle&&!c.swindleMoneyRules&&(
  ['complete','completed'].includes(c.status)||state.cards.some(card=>card.compId===c.id&&(card.gross||[]).some(v=>v!==''&&v!=null))
 )?{...c,swindleMoneyRules:swindleFinancialRules(league,c)}:c);
 return {...state,comps,leagues:state.leagues.map(l=>l.id===leagueId?{...l,swindleMoneyDefaults:next,updatedAt:new Date().toISOString()}:l)};
}
export function saveSwindleEventMoneyRules(state,competitionId,values){
 const c=state.comps.find(c=>c.id===competitionId),league=state.leagues.find(l=>l.id===c?.leagueId);
 if(!c||!league||c.historicalSwindle||['complete','completed'].includes(c.status)||state.cards.some(card=>card.compId===c.id&&(card.gross||[]).some(v=>v!==''&&v!=null)))throw Error('Played or completed event money rules cannot be rewritten.');
 const next=swindleFinancialRules(league,{swindleMoneyRules:values});
 validateSwindleRules({...swindleRules(league),...next});
 return {...state,comps:state.comps.map(item=>item.id===c.id?{...item,swindleMoneyRules:next,updatedAt:new Date().toISOString()}:item)};
}
