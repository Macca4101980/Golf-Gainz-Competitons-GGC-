import{isEnteredHoleScore,isNoReturnScore}from'./scoreInput.js';
import{compareVersionedRank,canonicalCompetitionState,competitionHandicapIndex,courseHandicap,playingHandicap,holeStrokes}from'./scoring.js';
import{competitionCourse}from'./competitionCourse.js';
import{rawTeamPlayingHandicap,teamPlayingHandicap}from'./advancedScoring.js';
import{pairDisplayName,pairForPlayers}from'./pairing.js';

export const GROUP_FORMATS=new Set(['scramble','scramble-standard','florida','pairs-scramble','foursomes','greensomes','gruesomes','pinehurst','foursomes-match','shamble','best1','best2','best3','cha-cha-cha','irish-fourball','bowmaker','alliance','yellow-ball']);
export const GROUP_FORMAT_RULES={
 scramble:{name:'Texas Scramble',mode:'team-gross',lowerWins:true},
 'scramble-standard':{name:'Scramble',mode:'team-gross',lowerWins:true},
 florida:{name:'Florida Scramble',mode:'team-gross',lowerWins:true},
 'pairs-scramble':{name:'Pairs Scramble',mode:'team-gross',lowerWins:true},
 foursomes:{name:'Foursomes',mode:'team-gross',lowerWins:true},
 greensomes:{name:'Greensomes',mode:'team-gross',lowerWins:true},
 gruesomes:{name:'Gruesomes',mode:'team-gross',lowerWins:true},
 pinehurst:{name:'Pinehurst / Chapman',mode:'team-gross',lowerWins:true},
 'foursomes-match':{name:'Foursomes Matchplay',mode:'team-gross',lowerWins:false},
 shamble:{name:'Shamble',mode:'stableford-combine',count:2,lowerWins:false},
 best1:{name:'Best 1',mode:'stableford-combine',count:1,lowerWins:false},
 best2:{name:'Best 2',mode:'stableford-combine',count:2,lowerWins:false},
 best3:{name:'Best 3',mode:'stableford-combine',count:3,lowerWins:false},
 'cha-cha-cha':{name:'Cha Cha Cha',mode:'stableford-combine',countByHole:i=>(i%3)+1,lowerWins:false},
 'irish-fourball':{name:'Irish Fourball',mode:'stableford-combine',countByHole:i=>i<6?1:i<12?2:i<17?3:4,lowerWins:false},
 bowmaker:{name:'Bowmaker',mode:'stableford-combine',count:2,lowerWins:false},
 alliance:{name:'Alliance',mode:'stableford-combine',count:2,lowerWins:false},
 'yellow-ball':{name:'Yellow Ball',mode:'yellow-ball',lowerWins:false}
};
export function isGroupFormat(format){return GROUP_FORMATS.has(format)}
export function stablefordPoints(gross,par,shots){return gross>0?Math.max(0,2+(par+shots-gross)):0}
function selectedIndexes(c,hs){return c.holesMode==='front9'?[0,1,2,3,4,5,6,7,8]:c.holesMode==='back9'?[9,10,11,12,13,14,15,16,17]:hs.map((_,i)=>i)}
function courseData(c,state){return competitionCourse(c,state)}
function cardFor(state,c,id){return(state.cards||[]).find(x=>x.compId===c.id&&x.playerId===id)}
function playerHole(state,c,id,h,i){const p=(state.players||[]).find(x=>x.id===id);const card=cardFor(state,c,id);const{tee,par,holes}=competitionCourse(c,state,card);const hole=holes[i]||h;const allowance=c.handicapAllowance??95;const ph=card?.playingHandicap??playingHandicap(card?.handicapIndexUsed??competitionHandicapIndex(c,state,id),tee,par,allowance);const gross=+(card?.gross?.[i]||0),shots=holeStrokes(ph,hole.si,holes.length);return{entered:isEnteredHoleScore(card?.gross?.[i]),id,name:p?.name||'Golfer',gross,shots,net:gross?gross-shots:null,points:stablefordPoints(gross,hole.par,shots)}}
// Ghost is a scorecard slot, never a player or a competition entrant.
export const GHOST_DRIVE_ID='__ggc_ghost__';
export const GHOST_SCRAMBLE_FORMATS=new Set(['scramble','scramble-standard','florida','pairs-scramble']);
export function ghostForTeam(c,group,ids=group?.playerIds||[]){
 if(!GHOST_SCRAMBLE_FORMATS.has(c?.format)||ids.length!==(c.format==='pairs-scramble'?1:3))return false;
 if(group?.startedAt||group?.submitted||(group?.teamGross||[]).some(isEnteredHoleScore))return group?.ghostGolfer===true;
 return c?.scrambleGhostEnabled===true&&group?.ghostGolfer!==false;
}
export function ghostRotationPlayer(ids,indexes,holeIndex){
 const position=indexes.indexOf(holeIndex);
 return (ids.length===3||ids.length===1)&&position>=0?ids[position%ids.length]:null;
}
export function scrambleTeamHandicap(playerIds,c,state,ghost=false){if(ghost&&c.format==='pairs-scramble'&&playerIds.length===1)playerIds=[playerIds[0],playerIds[0]];if(['pairs-scramble','foursomes','greensomes','gruesomes','pinehurst','foursomes-match'].includes(c.format)){const allowance=c.format==='pairs-scramble'&&c.scrambleRanking==='decimal'?rawTeamPlayingHandicap(playerIds,c,state):teamPlayingHandicap(playerIds,c,state);return competitionCourse(c,state).holes.length!==9&&['front9','back9'].includes(c.holesMode)?allowance/2:allowance}const{tee,par}=courseData(c,state);const hs=playerIds.map(id=>{const p=(state.players||[]).find(x=>x.id===id);return courseHandicap(competitionHandicapIndex(c,state,id),tee,par)}).sort((a,b)=>a-b);if(ghost&&GHOST_SCRAMBLE_FORMATS.has(c.format)&&hs.length===3){hs.push(hs.reduce((a,b)=>a+b,0)/3);hs.sort((a,b)=>a-b)}const pct=hs.length>=4?[.25,.20,.15,.10]:hs.length===3?[.30,.20,.10]:hs.length===2?[.35,.15]:[1];const allowance=hs.reduce((n,h,i)=>n+h*(pct[i]??0),0);return GROUP_FORMAT_RULES[c.format]?.mode==='team-gross'&&competitionCourse(c,state).holes.length!==9&&['front9','back9'].includes(c.holesMode)?allowance/2:allowance}
export const SCRAMBLE_RANKING_FORMATS=new Set(['scramble','scramble-standard','pairs-scramble','florida']);
export function scrambleCountback(a,b){
 const ah=a.holes.filter(Boolean),bh=b.holes.filter(Boolean);
 if(ah.length!==bh.length||a.complete!==ah.length||b.complete!==bh.length)return 0;
 for(const n of [9,6,3,1].filter(n=>n<ah.length)){
  const x=ah.slice(-n).reduce((v,h)=>v+h.gross,0)-a.teamHandicap*n/ah.length;
  const y=bh.slice(-n).reduce((v,h)=>v+h.gross,0)-b.teamHandicap*n/bh.length;
  if(Math.abs(x-y)>1e-8)return x-y;
 }return 0;
}
export function groupScore(group,c,state){
 state=canonicalCompetitionState(c,state);
 const ids=[...(group?.playerIds||group?.ids||[])].filter(Boolean);const rule=GROUP_FORMAT_RULES[c.format];if(!rule)return null;const{holes,tee,par}=courseData(c,state);const selected=selectedIndexes(c,holes);
 if(rule.mode==='team-gross'){const gross=group?.teamGross||[];const rawHcap=Number.isFinite(+group?.teamPlayingHandicap)&&!(c.competitionRulesVersion===2&&group?.teamPlayingHandicap==null)?+group.teamPlayingHandicap:scrambleTeamHandicap(ids,c,state,ghostForTeam(c,group,ids));const decimal=SCRAMBLE_RANKING_FORMATS.has(c.format)&&c.scrambleRanking==='decimal';const teamHcap=decimal?Math.round(rawHcap*10)/10:Math.round(rawHcap);let grossTotal=0,played=0,noReturn=false;const detail=holes.map((h,i)=>{if(!selected.includes(i))return null;const g=+(gross[i]||0);if(GROUP_FORMAT_RULES[c.format]?.mode==='team-gross'&&isNoReturnScore(gross[i])){played++;noReturn=true}if(!g)return{hole:i+1,gross:0,net:null};grossTotal+=g;played++;return{hole:i+1,gross:g,net:g}});const ranked=[...selected].filter(i=>holes[i]).sort((a,b)=>holes[a].si-holes[b].si||a-b);
 const allocated=c.competitionRulesVersion===2&&played<ranked.length?ranked.reduce((sum,i,rank)=>sum+(detail[i]?.gross>0?scrambleHoleAllowance(teamHcap,rank+1,ranked.length):0),0):teamHcap;
 const net=Math.round((grossTotal-allocated)*10)/10;
 return{playerIds:ids,holes:detail,gross:grossTotal,teamHandicap:teamHcap,net,points:0,complete:played,noReturn,rankValue:net,lowerWins:true}}
 let total=0,played=0,observed=0;const detail=holes.map((h,i)=>{if(!selected.includes(i))return null;const rows=ids.map(id=>playerHole(state,c,id,h,i,tee,par));if(!rows.some(r=>r.entered))return{hole:i+1,points:0,counted:[],players:rows};let counted=[];
 if(rule.mode==='yellow-ball'){const yellowIndex=selected.indexOf(i)%Math.max(1,ids.length),yellow=rows[yellowIndex],others=rows.filter((_,x)=>x!==yellowIndex&&_.gross>0).sort((a,b)=>b.points-a.points);counted=[yellow,...others.slice(0,1)].filter(r=>r?.gross>0)}
 else{const count=rule.countByHole?rule.countByHole(selected.indexOf(i)):(['best1','best2','best3'].includes(c.format)?rule.count:(c.groupScoresCount??rule.count??2));counted=rows.filter(r=>r.gross>0).sort((a,b)=>b.points-a.points).slice(0,count)}
 const pts=counted.reduce((n,r)=>n+r.points,0);total+=pts;observed++;if(c.competitionRulesVersion!==2||rows.every(r=>r.entered))played++;return{hole:i+1,points:pts,counted:counted.map(r=>r.id),yellowBallId:rule.mode==='yellow-ball'?ids[selected.indexOf(i)%Math.max(1,ids.length)]:null,players:rows}});
 return{playerIds:ids,holes:detail,points:total,complete:played,...(c.competitionRulesVersion===2?{observed}:{}),rankValue:total,lowerWins:false}
}
export function groupLeaderboard(c,state,{display=false}={}){return(c.roundGroups||[]).map(g=>{const pair=pairForPlayers(c,g.playerIds||[]);return{...groupScore(g,c,state),groupId:g.id,name:pair?pairDisplayName(pair,state):(g.name||((g.playerIds||[]).map(id=>(state.players||[]).find(p=>p.id===id)?.name).filter(Boolean).join(' + ')||'Group'))}}).filter(r=>display&&c.competitionRulesVersion===2?(r.complete>0||r.observed>0):r.complete>0&&!r.noReturn).sort((a,b)=>GROUP_FORMAT_RULES[c.format]?.mode==='team-gross'&&a.complete!==b.complete?b.complete-a.complete:a.lowerWins?(a.rankValue-b.rankValue||(SCRAMBLE_RANKING_FORMATS.has(c.format)&&['decimal','countback'].includes(c.scrambleRanking)?scrambleCountback(a,b):0)):b.rankValue-a.rankValue)}

// Read-only scramble presentation. The authoritative groupScore/groupLeaderboard
// functions remain unchanged for scorecards, countback, payouts and persistence.
export function scrambleHoleAllowance(handicap,si,holeCount){
 const tenths=Math.round(Math.abs(handicap)*10),rank=handicap<0?holeCount-si+1:si;
 const units=Math.floor(tenths/(holeCount*10))*10+Math.min(10,Math.max(0,tenths%(holeCount*10)-(rank-1)*10));
 return (handicap<0?-units:units)/10;
}
export function groupDisplayLeaderboard(c,state,{final=false}={}){
 const rows=groupLeaderboard(c,state,{display:true});
 if(c.competitionRulesVersion===2){
  const {holes}=courseData(c,state),indexes=selectedIndexes(c,holes).filter(i=>holes[i]);
  const projected=rows.map(r=>!final&&SCRAMBLE_RANKING_FORMATS.has(c.format)?{...r,liveNetToPar:Math.round((r.net-indexes.reduce((n,i)=>n+(r.holes[i]?.gross>0?holes[i].par:0),0))*10)/10}:r);
  return projected.sort((a,b)=>compareVersionedRank(a,b,c,indexes,{final,provisional:!!c.projectedHiddenHoles?.length}));
 }
 if(!SCRAMBLE_RANKING_FORMATS.has(c.format)||final||!rows.length)return rows;
 const {holes}=courseData(c,state);
 const indexes=selectedIndexes(c,holes).filter(i=>holes[i]);
 const target=indexes.length;
 // Use the original stroke index order; re-rank just the selected nine on a
 // half-round so its allocated shots sum to its actual nine-hole handicap.
 const bySi=[...indexes].sort((a,b)=>Number(holes[a].si)-Number(holes[b].si)||a-b);
 const rankByIndex=new Map(bySi.map((i,rank)=>[i,rank+1]));
 const teamOrder=new Map((c.roundGroups||[]).map((g,i)=>[g.id,i]));
 if(!target||(rows.length===(c.roundGroups||[]).length&&rows.every(r=>r.complete===target)))return rows;
 return rows.map(r=>{
  const tenths=r.holes.reduce((sum,h,i)=>h?.gross>0&&rankByIndex.has(i)
   ?sum+(h.gross-Number(holes[i].par))*10-Math.round(scrambleHoleAllowance(r.teamHandicap,rankByIndex.get(i),target)*10):sum,0);
  return {...r,liveNetToPar:tenths/10};
 }).sort((a,b)=>a.liveNetToPar-b.liveNetToPar||b.complete-a.complete||teamOrder.get(a.groupId)-teamOrder.get(b.groupId));
}
export function groupDisplayResult(row){
 if(row.noReturn)return 'N/R';
 if(row.liveNetToPar===undefined)return row.lowerWins?`${row.rankValue} net`:`${row.points} pts`;
 const n=row.liveNetToPar;
 return n===0?'E':`${n>0?'+':''}${n}`;
}
