import {winterLeagueTable,compareLeagueTeams} from './winterLeague.js';
import {seasonStandings} from './seasonCompetition.js';

export function publicVisibility(c,now=Date.now()){
 const e=c?.resultsEmbargo,release=Date.parse(e?.releaseAt);
 if(e?.enabled&&(!Number.isFinite(release)||(e.provisionalAt&&!Number.isFinite(Date.parse(e.provisionalAt)))))return {provisional:true,visibleThrough:0};
 const provisional=!!(e?.enabled&&Number.isFinite(release)&&now<release),at=Date.parse(e?.provisionalAt);
 return {provisional,visibleThrough:provisional?(Number.isFinite(at)&&now<at?0:Math.max(1,Math.min(17,Number(e.visibleThroughHole)||15))):18};
}

// App and shared tables count visible provisional holes among the best scores.
// The final-results engine remains separate so unreleased prizes stay withheld.
export function leagueDisplayTable(league,state,now=Date.now()){
 if(league.seasonRules){
  const season=seasonStandings(league,state,{now});
  return {...season,provisional:false,visibleThrough:18,weekly:[],table:season.rows.map(row=>({...row,id:row.playerId,name:row.player.name,finalCut:0,counting:row.results.filter(result=>row.countingCompetitionIds.includes(result.competitionId)).map(result=>({...result,points:result.value}))}))};
 }
 const visibility=new Map((state.comps||[]).filter(c=>c.leagueId===league.id).map(c=>[c.id,publicVisibility(c,now)]));
 const masked={...state,cards:(state.cards||[]).map(card=>{
  const view=visibility.get(card.compId);
  return view?.provisional?{...card,gross:(card.gross||[]).map((v,i)=>i<view.visibleThrough?v:'')}:card;
 })};
 const result=winterLeagueTable(league,masked,new Date(now));
 const blocked=new Set([...visibility].filter(([,v])=>v.provisional).map(([id])=>id));
 if(blocked.size){
  result.table=result.table.map(team=>{
   const visible=team.weeks.filter(w=>visibility.get(w.compId)?.visibleThrough!==0&&Number.isFinite(w.points));
   const counting=[...visible].sort((a,b)=>b.points-a.points).slice(0,result.bestCount);
   // Keep the engine's accumulated cut and provisional marker together. The
   // largest single weekly cut is not the handicap adjustment carried forward.
   return {...team,total:counting.reduce((n,w)=>n+w.points,0),played:visible.length,counting,countingIds:new Set(counting.map(w=>w.compId))};
  });
  result.table.sort(compareLeagueTeams);
  result.table.forEach((team,i)=>{team.position=team.played?i+1:null});
 }
 result.weekly=result.weekly.map(w=>({...w,provisional:visibility.get(w.comp.id)?.provisional===true}));
 result.provisional=result.weekly.some(w=>w.provisional&&w.rows.some(r=>r.complete>0));
 result.visibleThrough=result.provisional?Math.min(...result.weekly.filter(w=>w.provisional&&w.rows.some(r=>r.complete>0)).map(w=>visibility.get(w.comp.id).visibleThrough)):18;
 return result;
}
