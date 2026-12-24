import {competitionCourse} from './competitionCourse.js';
import {playingHandicap,holeStrokes,competitionHandicapIndex} from './scoring.js';
import {isSharedBallPairFormat} from './pairing.js';
import {isEnteredHoleScore,isNoReturnScore} from './scoreInput.js';
const ownBallFormats=new Set(['stableford','stroke','gross-stroke','par-bogey','max-score','modified-stableford','eclectic','waltz','blind-pairs','4bbb','4bbb-stableford','4bbb-stroke','aggregate-pairs','aggregate-stableford','aggregate-stroke','multiplier-stableford','quota']);
export const usable=c=>c&&ownBallFormats.has(c.format)&&!isSharedBallPairFormat(c.format)&&!['draft','cancelled','deleted'].includes(c.status)&&!c.historical;
export const key=(compId,dayId)=>JSON.stringify([compId,dayId||null]);
const dateLabel=value=>value?new Date(value).toLocaleDateString('en-GB',{day:'numeric',month:'short'}):'';
export const sourceLabel=(c,d)=>[c.name,d?.name,dateLabel(d?.starts||c.starts)].filter(Boolean).join(' · ');
export function options(state,c,pid,includeOld=false){
 return (state.comps||[]).filter(x=>usable(x)&&x.societyId===c.societyId&&((x.entries||[]).includes(pid)||(state.cards||[]).some(card=>card.compId===x.id&&card.playerId===pid))&&(includeOld||x.id===c.id||!x.ends||Date.parse(x.ends)>Date.now()-7*86400000))
 .flatMap(x=>x.format==='eclectic'?(x.roundSchedule||[]).filter(d=>includeOld||Date.parse(d.ends)>Date.now()-7*86400000).map(d=>({compId:x.id,dayId:d.id,label:sourceLabel(x,d),starts:d.starts})):[{compId:x.id,dayId:null,label:sourceLabel(x),starts:x.starts}])
 .sort((a,b)=>a.compId===c.id&&b.compId!==c.id?-1:b.compId===c.id&&a.compId!==c.id?1:(Date.parse(a.starts)||0)-(Date.parse(b.starts)||0));
}
function source(g,reply,state){
 const compId=reply?.comp_id||g.compId,dayId=reply?reply.day_id:g.dayId;
 const c=state.comps.find(x=>x.id===compId),card=state.cards.find(x=>x.compId===compId&&x.playerId===g.playerId);
 if(!usable(c))return null;
 let actual=card;
 if(c.format==='eclectic'){
  if(!dayId)return null;
  const archived=card?.eclecticRounds?.find(r=>r.scheduleId===dayId);
  actual=archived?{...card,...archived}:card?.eclecticDayId===dayId?card:null;
 }
 const {course,tee,holes,par}=competitionCourse(c,state,actual);
 const indexes=c.holesMode==='front9'?[0,1,2,3,4,5,6,7,8]:c.holesMode==='back9'?[9,10,11,12,13,14,15,16,17]:holes.map((_,i)=>i);
 if(!course||!tee||!indexes.length||indexes.some(i=>!holes[i]))return null;
 const hi=actual?.handicapIndexUsed??competitionHandicapIndex(c,state,g.playerId);
 return {g,course,tee,holes,indexes,par,hi,gross:actual?.gross||[],label:sourceLabel(c,c.roundSchedule?.find(d=>d.id===dayId))};
}
export function calculateSideMatch(m,replies,state){
 const sources=m.golfers.map(g=>source(g,replies.find(r=>r.user_id===g.userId),state));
 if(sources.some(s=>!s))return {error:'Waiting for eligible linked scorecards.'};
 const first=sources[0];
 if(sources.some(s=>s.course.id!==first.course.id||s.indexes.join()!==first.indexes.join()||s.indexes.some(i=>s.holes[i].par!==first.holes[i].par)))return {error:'Linked rounds must use the same course and holes.'};
 const ph=sources.map(s=>m.method==='gross'?0:playingHandicap(s.hi,s.tee,s.par,m.allowance));
 const matchBase=m.mode==='match'?Math.min(...ph):0;
 const values=sources.map((s,j)=>s.indexes.map(i=>{
  const raw=s.gross[i];if(!isEnteredHoleScore(raw))return null;
  if(isNoReturnScore(raw))return m.mode==='stableford'?0:m.mode==='match'?Infinity:'NR';
  const net=Number(raw)-holeStrokes(ph[j]-matchBase,s.holes[i].si,s.holes.length);
  return m.mode==='stableford'?Math.max(0,s.holes[i].par+2-net):net;
 }));
 const individual=values.map((v,j)=>({name:sources[j].g.name,handicap:ph[j],through:v.filter(x=>x!==null).length,score:v.includes('NR')?'N/R':m.mode==='match'?null:v.reduce((t,x)=>t+(typeof x==='number'?x:0),0)}));
 const size=sources.length/2;
 const side=(i,offset)=>{
  const v=values.slice(offset,offset+size).map(a=>a[i]);
  if(v.some(x=>x===null))return null;
  if(m.method==='aggregate')return v.includes('NR')?'NR':v.reduce((a,b)=>a+b,0);
  if(m.mode==='stableford')return Math.max(...v);
  const normal=v.filter(x=>x!=='NR');
  return normal.length?Math.min(...normal):'NR';
 };
 let a=0,b=0,through=0,nrA=false,nrB=false,decided=null;
 for(let i=0;i<first.indexes.length;i++){
  if(decided)break;
  const x=side(i,0),y=side(i,size);
  if(x===null||y===null){if(m.mode==='match')break;continue;}through++;
  if(m.mode==='match'){
    if(x<y)a++;else if(y<x)b++;
    if(Math.abs(a-b)>first.indexes.length-through)decided=through===first.indexes.length?`${Math.abs(a-b)} up`:`${Math.abs(a-b)}&${first.indexes.length-through}`;
  }else{if(x==='NR')nrA=true;else a+=x;if(y==='NR')nrB=true;else b+=y}
 }
 return {individual,through,total:first.indexes.length,a:nrA?'N/R':a,b:nrB?'N/R':b,decided,labels:sources.map(s=>s.label)};
}

// Match metadata is separate from scorecards. All score reads use original saved cards.
export function sideMatchStatus(match,replies){
 const rs=replies.filter(r=>r.match_id===match.id);
 if(rs.some(r=>r.decision==='declined'))return 'declined';
 return match.golfers.every(g=>g.userId===match.creator||rs.some(r=>r.user_id===g.userId&&r.decision==='accepted'))?'accepted':'pending';
}
export function linkedSideMatches(matches,replies,uid,c,day){
 return matches.filter(m=>{
  const g=m.golfers.find(g=>g.userId===uid),r=replies.find(r=>r.match_id===m.id&&r.user_id===uid);
  if(!g||r?.decision==='declined')return false;
  return (r?.comp_id||g.compId)===c.id&&(c.format!=='eclectic'||!day||(r?r.day_id:g.dayId)===day);
 });
}
export async function fetchSavedLinkedCards(client,matches,replies){
 const pairs=matches.filter(m=>sideMatchStatus(m,replies)==='accepted').flatMap(m=>m.golfers.map(g=>{
  const r=replies.find(r=>r.match_id===m.id&&r.user_id===g.userId);
  return {compId:r?.comp_id||g.compId,playerId:g.playerId};
 }));
 if(!pairs.length)return [];
 const compIds=[...new Set(pairs.map(p=>p.compId))],playerIds=[...new Set(pairs.map(p=>p.playerId))];
 const {data,error}=await client.from('ggc_records').select('data').eq('kind','cards').eq('deleted',false).in('data->>compId',compIds).in('data->>playerId',playerIds);
 if(error)throw error;
 return (data||[]).map(r=>r.data).filter(c=>c&&pairs.some(p=>p.compId===c.compId&&p.playerId===c.playerId));
}
