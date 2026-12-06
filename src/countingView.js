import {countingLimit} from './countingRules.js';
import {effectiveSeasonRules} from './seasonCompetition.js';
import {swindleRules,isSwindle} from './swindleRules.js';

// A read-only standings projection. The saved league and its scoring rules stay intact.
export function leagueCountingView(league,state,showAll=false){
 const excluded=new Set(league.oomSettings?.excludedCompIds||[]);
 const available=(state.comps||[]).filter(c=>c.leagueId===league.id&&!['cancelled','deleted'].includes(c.status)&&!excluded.has(c.id)).length;
 let configured;
 if(league.historicalSwindle)configured=league.historicalSwindle.bestCount||8;
 else if(isSwindle(league))configured=swindleRules(league).bestCount;
 else if(league.seasonRules)configured=effectiveSeasonRules(league).bestCount;
 else configured=league.oomSettings?.bestCount??league.handicapSettings?.bestCount??8;
 configured=Math.max(0,Math.floor(Number(configured)||0));
 const best=countingLimit(configured,available,league.oomSettings?.cancellationPolicy);
 const hasChoice=best>0&&best<available,all=showAll&&hasChoice;
 const count=all||!configured?available:best;
 const projected={...league,oomSettings:{...league.oomSettings,bestCount:all||configured===0?0:best,...(all?{cancellationPolicy:'fixed'}:{})}};
 if(league.seasonRules)projected.seasonRules={...league.seasonRules,bestCount:all?0:configured};
 if(isSwindle(league)){
  projected.swindleRules={...league.swindleRules,bestCount:Math.max(1,count)};
  projected.swindleMoneyDefaults={...league.swindleMoneyDefaults,bestCount:Math.max(1,count)};
 }
 if(league.historicalSwindle)projected.historicalSwindle={...league.historicalSwindle,bestCount:Math.max(1,count)};
 return {league:projected,available,best,count,hasChoice,all,title:hasChoice&&!all?`Best ${best} of ${available}`:`All ${available} round${available===1?'':'s'}`};
}
