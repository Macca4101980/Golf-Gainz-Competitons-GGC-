import React,{useEffect,useState} from 'react';
import {competitionCourse} from './competitionCourse.js';
import {playingHandicap,holeStrokes,competitionHandicapIndex} from './scoring.js';
import {isSharedBallPairFormat} from './pairing.js';
import {isEnteredHoleScore,isNoReturnScore} from './scoreInput.js';
import {activeEclecticDay} from './roundSchedule.js';

const modeNames={stableford:'Stableford',stroke:'Stroke Play',match:'Match Play'};
const methodNames={net:'Nett',gross:'Gross',betterball:'Better Ball',aggregate:'Aggregate'};
const names=m=>m.golfers.map(g=>g.name);
const title=m=>`${m.golfers.length===4?'Pairs':'Individual'} · ${methodNames[m.method]} · ${modeNames[m.mode]}`;
const ownBallFormats=new Set(['stableford','stroke','gross-stroke','par-bogey','max-score','modified-stableford','eclectic','waltz','blind-pairs','4bbb','4bbb-stableford','4bbb-stroke','aggregate-pairs','aggregate-stableford','aggregate-stroke','multiplier-stableford','quota']);
const usable=c=>c&&ownBallFormats.has(c.format)&&!isSharedBallPairFormat(c.format)&&!['draft','cancelled','deleted'].includes(c.status)&&!c.historical;
const key=(compId,dayId)=>JSON.stringify([compId,dayId||null]);
const dateLabel=value=>value?new Date(value).toLocaleDateString('en-GB',{day:'numeric',month:'short'}):'';
const sourceLabel=(c,d)=>[c.name,d?.name,dateLabel(d?.starts||c.starts)].filter(Boolean).join(' · ');
function options(state,c,pid,includeOld=false){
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
  const x=side(i,0),y=side(i,size);
  if(x===null||y===null){if(m.mode==='match')break;continue;}through++;
  if(m.mode==='match'){
    if(decided)break;
    if(x<y)a++;else if(y<x)b++;
    if(Math.abs(a-b)>first.indexes.length-through)decided=`${Math.abs(a-b)}&${first.indexes.length-through}`;
  }else{if(x==='NR')nrA=true;else a+=x;if(y==='NR')nrB=true;else b+=y}
 }
 return {individual,through,total:first.indexes.length,a:nrA?'N/R':a,b:nrB?'N/R':b,decided,labels:sources.map(s=>s.label)};
}
function SourceSelect({state,c,pid,value,onChange}){
 const opts=options(state,c,pid);
 return <select aria-label="Linked competition" value={value||''} onChange={e=>onChange(e.target.value)}><option value="">Select their competition / day</option>{opts.map(x=><option key={key(x.compId,x.dayId)} value={key(x.compId,x.dayId)}>{x.label}</option>)}</select>;
}
function Result({match,replies,state}){
 const result=calculateSideMatch(match,replies,state),n=match.golfers.length/2;
 if(result.error)return <p className="muted">{result.error}</p>;
 const {a,b,through,total,individual,decided}=result;
 const matchplay=match.mode==='match',unit=match.mode==='stableford'?' pts':'';
 const matchText=through===0?'Not started':a===b?'All square':(a>b?names(match).slice(0,n):names(match).slice(n)).join(' & ')+(decided?' wins '+decided:' '+Math.abs(a-b)+' up');
 return <><div className="sm-scores"><div><small>{names(match).slice(0,n).join(' & ')}</small><strong>{matchplay?(a>b?Math.abs(a-b)+' UP':a===b?'AS':'−'+(b-a)):a+unit}</strong></div><div><small>{names(match).slice(n).join(' & ')}</small><strong>{matchplay?(b>a?Math.abs(a-b)+' UP':a===b?'AS':'−'+(a-b)):b+unit}</strong></div></div><p className="sm-through">{matchplay?matchText+' · ':''}{through}/{total} common holes scored</p><details><summary>Individual cards & linked competitions</summary>{individual.map((v,i)=><div className="sm-individual" key={i}><span><b>{v.name}</b><small>{result.labels[i]} · PH {v.handicap} · {v.through}/{total}</small></span><b>{v.score===null?'—':v.score+unit}</b></div>)}</details></>;
}
export default function SideMatches({c,state,me,client,position='bottom',demo=null}){
 const [matches,setMatches]=useState(demo?.matches||[]),[replies,setReplies]=useState(demo?.replies||[]),[error,setError]=useState(''),[busy,setBusy]=useState(false),[open,setOpen]=useState(demo?.expanded||false),[creating,setCreating]=useState(demo?.creating||false);
 const [mode,setMode]=useState('stableford'),[type,setType]=useState('pairs'),[method,setMethod]=useState('betterball'),[allowance,setAllowance]=useState(100);
 const [golfers,setGolfers]=useState(demo?.golfers||[me?.id||'','','','']),[sources,setSources]=useState(demo?.sources||{}),[changeSources,setChangeSources]=useState({});
 const uid=me?.authUserId;
 const society=state.societies.find(s=>s.id===c.societyId);
 const roster=(state.players||[]).filter(p=>p.authUserId&&!p.placeholder&&!p.unclaimed&&[society?.ownerId,...(society?.members||[]),...(society?.admins||[])].includes(p.id));
 const day=activeEclecticDay(c)?.id||null;
 async function refresh(){if(!client||!uid)return;const {data,error}=await client.from('ggc_side_matches').select('*').eq('society_id',c.societyId).order('created_at',{ascending:false});if(error){setError(error.message);return;}setMatches(data||[]);if(data?.length){const r=await client.from('ggc_side_match_replies').select('*').in('match_id',data.map(m=>m.id));if(!r.error)setReplies(r.data||[]);else setError(r.error.message)}else setReplies([]);}
 useEffect(()=>{if(!client||!uid||!usable(c))return;let active=true;const run=()=>{if(active)void refresh()};run();const t=setInterval(run,15000);window.addEventListener('ggc-side-match-change',run);return()=>{active=false;clearInterval(t);window.removeEventListener('ggc-side-match-change',run)}},[client,uid,c.societyId,c.id]);
 if(!usable(c)||!uid||(!client&&!demo)||!society)return null;
 const linked=matches.filter(m=>{const g=m.golfers.find(g=>g.userId===uid),r=replies.find(r=>r.match_id===m.id&&r.user_id===uid);if(!g||r?.decision==='declined')return false;return (r?.comp_id||g.compId)===c.id&&(c.format!=='eclectic'||!day||(r?r.day_id:g.dayId)===day)});
 const pending=linked.filter(m=>m.creator!==uid&&!replies.some(r=>r.match_id===m.id&&r.user_id===uid));
 async function act(match,decision){setBusy(true);setError('');try{const g=match.golfers.find(x=>x.userId===uid),selected=changeSources[match.id]||key(g.compId,g.dayId),[compId,dayId]=JSON.parse(selected);const row={match_id:match.id,user_id:uid,decision,comp_id:compId,day_id:dayId};if(demo){setReplies(x=>[...x.filter(r=>!(r.match_id===match.id&&r.user_id===uid)),row]);return;}const {error}=await client.from('ggc_side_match_replies').upsert(row,{onConflict:'match_id,user_id'});if(error)throw error;window.dispatchEvent(new Event('ggc-side-match-change'));await refresh();}catch(e){setError(e.message)}finally{setBusy(false)}}
 async function create(){setBusy(true);setError('');try{
  const ids=golfers.slice(0,type==='pairs'?4:2);
  if(ids.some(x=>!x)||new Set(ids).size!==ids.length)throw Error('Choose a different golfer for every position.');
  const selected=ids.map(id=>{const p=roster.find(p=>p.id===id),pick=id===me.id?key(c.id,day):sources[id];if(!p||!pick)throw Error('Select a linked competition for every golfer.');const [compId,dayId]=JSON.parse(pick);if(!options(state,c,id,true).some(o=>o.compId===compId&&o.dayId===dayId))throw Error('Choose an eligible competition and round.');return {playerId:id,userId:p.authUserId,name:p.name,compId,dayId}});
  const row={society_id:c.societyId,mode,method,allowance:method==='gross'?0:Number(allowance),golfers:selected};
  if(demo){setMatches(x=>[...x,{...row,id:'demo-new',creator:uid}]);}else{const {error}=await client.from('ggc_side_matches').insert(row);if(error)throw error;window.dispatchEvent(new Event('ggc-side-match-change'));await refresh();}
  setCreating(false);setOpen(true);
 }catch(e){setError(e.message)}finally{setBusy(false)}}
 const styles=<style>{`
 .sm-card{border:1px solid #435747;border-radius:16px;padding:14px;margin:12px 0;background:#14251a;color:#eef6ec}
 .sm-card button,.sm-card select{min-height:44px}.sm-card select{width:100%;margin:6px 0;color:#ebf3e9;background:#17291d;border:1px solid #54705b;border-radius:10px;padding:10px;font:inherit}
 .sm-title{display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;text-align:left;background:transparent;border:0!important;color:inherit!important;padding:4px 0;font-weight:800;font-size:16px;cursor:pointer}
 .sm-flex{display:flex;gap:8px;align-items:center}.sm-flex>*{flex:1}.sm-card small{display:block;color:#bad0bd;font-size:12px;line-height:1.45}
 .sm-card label{display:block;font-size:13px;font-weight:700;margin-top:10px}.sm-card h3{margin:0 0 6px}.sm-card p{margin:8px 0}
 .sm-scores{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:12px 0 4px}.sm-scores>div{padding:12px;border-radius:12px;background:#203b27;min-width:0}.sm-scores strong{display:block;font-size:24px;color:#9af16a;margin-top:4px}
 .sm-through{font-size:12px;color:#bad0bd;text-align:center}.sm-individual{display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-top:1px solid #435747;gap:12px}.sm-card summary{cursor:pointer;font-weight:700;padding:8px 0}
 .sm-invite{border-color:#8be855}.sm-pending{color:#ffdd9a;font-size:13px}.sm-form{border-top:1px solid #435747;margin-top:10px;padding-top:8px}.sm-team{margin-top:14px;color:#a4e8a4;font-size:13px;font-weight:800}
 .sm-card .sm-primary{background:#79e747;color:#10220e;border:0;border-radius:10px;font-weight:800;padding:10px 14px;cursor:pointer;width:100%}.sm-card .sm-secondary{border:1px solid #58735e;border-radius:10px;background:#203627;color:#eff7ee;padding:10px;font-weight:700;width:100%;cursor:pointer}.sm-card button:disabled{opacity:.55}
 `}</style>;
 if(position==='top')return pending.length?<>{styles}{pending.map(m=><section className="sm-card sm-invite" key={m.id}><h3>SIDE MATCH INVITE</h3><small>From {m.golfers.find(g=>g.userId===m.creator)?.name}</small><p><b>{title(m)}</b></p><details><summary>ⓘ Teams and match details</summary><p>{names(m).slice(0,m.golfers.length/2).join(' & ')} vs {names(m).slice(m.golfers.length/2).join(' & ')}</p><small>{m.allowance}% handicap allowance · independent of league cuts</small></details><label>Use this competition scorecard</label><SourceSelect state={state} c={c} pid={me.id} value={changeSources[m.id]||key(m.golfers.find(g=>g.userId===uid).compId,m.golfers.find(g=>g.userId===uid).dayId)} onChange={v=>setChangeSources(x=>({...x,[m.id]:v}))}/><div className="sm-flex"><button className="sm-secondary" disabled={busy} onClick={()=>act(m,'declined')}>DECLINE</button><button className="sm-primary" disabled={busy} onClick={()=>act(m,'accepted')}>ACCEPT</button></div>{error&&<p role="alert">{error}</p>}</section>)}</>:null;
 return <section className="sm-card">{styles}<button className="sm-title" aria-expanded={open||creating} onClick={()=>{setOpen(!open);if(open)setCreating(false)}}><span>SIDE MATCHES {linked.length?(`(${linked.length})`):''}</span><span>{open||creating?'⌃':'⌄'}</span></button><small>Private · Scores come from the existing scorecards</small>
 {(open||creating)&&<><button className="sm-primary" style={{marginTop:12}} onClick={()=>setCreating(!creating)}>{creating?'CANCEL':'＋ CREATE SIDE MATCH'}</button>
 {creating&&<div className="sm-form"><label>Scoring format</label><select value={mode} onChange={e=>{setMode(e.target.value);if(e.target.value==='match'&&method==='aggregate')setMethod('betterball')}}><option value="match">Match Play</option><option value="stroke">Stroke Play</option><option value="stableford">Stableford</option></select><label>Individual or Pairs</label><select value={type} onChange={e=>{setType(e.target.value);setMethod(e.target.value==='pairs'?'betterball':'net');setGolfers([me.id,'','',''])}}><option value="individual">Individual</option><option value="pairs">Pairs</option></select><label>Competition type</label><select value={method} onChange={e=>setMethod(e.target.value)}>{type==='pairs'?<><option value="betterball">Better Ball</option>{mode!=='match'&&<option value="aggregate">Aggregate</option>}</>:<><option value="net">Nett</option><option value="gross">Gross</option></>}</select>{method!=='gross'&&<><label>Handicap allowance (%)</label><select value={allowance} onChange={e=>setAllowance(+e.target.value)}>{[100,95,90,85,80,75,50,0].map(n=><option key={n} value={n}>{n}%</option>)}</select><small>No league cuts applied</small></>}
 {golfers.slice(0,type==='pairs'?4:2).map((id,i)=><React.Fragment key={i}>{(i===0||i===(type==='pairs'?2:1))&&<div className="sm-team">{i===0?'YOUR SIDE':'OPPOSITION'}</div>}<label>{i===0?'You':`Golfer ${i+1}`}</label><select disabled={i===0} value={id} onChange={e=>setGolfers(x=>x.map((v,j)=>j===i?e.target.value:v))}><option value="">Choose golfer</option>{roster.filter(p=>p.id===id||!golfers.includes(p.id)).sort((a,b)=>a.name.localeCompare(b.name)).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select>{id&&(i===0?<small>{sourceLabel(c,c.roundSchedule?.find(d=>d.id===day))}</small>:<SourceSelect state={state} c={c} pid={id} value={sources[id]||''} onChange={v=>setSources(x=>({...x,[id]:v}))}/>)}</React.Fragment>)}
 <button className="sm-primary" disabled={busy} onClick={create}>SEND SIDE MATCH INVITES</button></div>}
 {linked.map(m=>{const rs=replies.filter(r=>r.match_id===m.id),declined=rs.some(r=>r.decision==='declined'),all=m.golfers.every(g=>g.userId===m.creator||rs.some(r=>r.user_id===g.userId&&r.decision==='accepted'));return <details className="sm-form" key={m.id} open={demo?.expanded||undefined}><summary>{title(m)}</summary><small>{m.allowance}% handicap allowance</small><p>{names(m).slice(0,m.golfers.length/2).join(' & ')} vs {names(m).slice(m.golfers.length/2).join(' & ')}</p>{declined?<p className="sm-pending">Invitation declined — match not active</p>:all?<Result match={m} replies={rs} state={state}/>:<><p className="sm-pending">Waiting for {m.golfers.filter(g=>g.userId!==m.creator&&!rs.some(r=>r.user_id===g.userId&&r.decision==='accepted')).map(g=>g.name).join(', ')}</p>{pending.includes(m)&&<small>Accept or decline at the top of this card.</small>}</>}</details>})}
 </>}{error&&<p role="alert" className="sm-pending">{error}</p>}</section>;
}
