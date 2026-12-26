import React,{useEffect,useMemo,useRef,useState} from 'react';
import {STAT_CLUBS,createHoleStatsStore,statsRoundKey} from './holeStats.js';
import GolfGainConnectionDialog,{useGolfGainConnection} from './GolfGainConnection.jsx';
import {supportsPersonalStats} from './statsEligibility.js';
import './myHoleStats.css';

export function useMyHoleStats({client,userId,playerId,competition,card}){
 const supported=supportsPersonalStats(competition);
 const connection=useGolfGainConnection(client,userId);
 const [snapshot,setSnapshot]=useState({values:{},pending:{},error:''});
 const roundKey=statsRoundKey(competition,card);
 const store=useMemo(()=>createHoleStatsStore({client,userId,playerId,competitionId:competition.id,roundKey,storage:localStorage,onChange:setSnapshot}),[client,userId,playerId,competition.id,roundKey]);
 useEffect(()=>{setSnapshot(store.snapshot());if(supported)void store.load().catch(()=>{});return()=>{store.dispose();};},[store,supported]);
 useEffect(()=>{if(!supported||!connection.canTrack||!Object.keys(snapshot.pending).length)return;const timer=setTimeout(()=>{void store.flush().catch(()=>{});},450);return()=>clearTimeout(timer);},[store,snapshot.pending,connection.canTrack,supported]);
 const current=snapshot.key===store.snapshot().key?snapshot:store.snapshot();
 const canTrack=supported&&connection.canTrack;
 return {connection,supported,canTrack,enabled:canTrack&&current.values[0]?.tracking===true,values:current.values,error:current.error,pending:Object.keys(current.pending).length>0,setTracking:value=>{if(canTrack)store.patch(0,{tracking:value});},patch:(hole,change)=>{if(canTrack)store.patch(hole,change);},flush:()=>canTrack?store.flush():Promise.resolve()};
}

export function TrackMyStats({stats,eligible=true}){
 const [info,setInfo]=useState(false),[manage,setManage]=useState(false);
 if(!stats.supported)return null;
 const connection=stats.connection,available=eligible&&stats.canTrack;
 return <div className={`trackMyStats ${available?'':'statsUnavailable'}`}><label><input type="checkbox" checked={available&&stats.enabled} disabled={!available} onChange={e=>stats.setTracking(e.target.checked)}/><b>Track my stats for Golf Gain</b></label><button type="button" className="statsInfoButton" aria-label="About Golf Gain stats" aria-expanded={info} onClick={()=>setInfo(v=>!v)}>ⓘ</button>{info&&<div className="statsInfo"><p>Record your tee shots, greens in regulation, putts, clubs, penalties and first-putt distance. Every field is optional. Stats are private to you in GGC.</p><p>Your competition scorecard works exactly as normal with this box unticked.</p><p>{connection.loading?'Checking your Golf Gain connection…':connection.linked?'Your Golf Gain account is linked. Recording stats is your choice for each new round.':connection.testing?'Test mode: try recording stats here without linking. Nothing is sent to Golf Gain.':'Link your Golf Gain account to enable stats tracking. You will approve the connection before stats are shared.'}</p><button type="button" className="secondary golfGainLinkAction" onClick={()=>setManage(true)}>{connection.linked?'Manage Golf Gain connection':'Link Golf Gain'}</button>{connection.error&&<p role="status">{connection.error}</p>}</div>}{(!eligible||stats.error)&&<small role="status">{stats.error||'Select yourself in the playing group to track your stats.'}</small>}{manage&&<GolfGainConnectionDialog connection={connection} onClose={()=>setManage(false)}/>}</div>;
}

// Native touch scrolling supplies momentum; scroll snap settles the selection.
function StatWheel({label,value,options,onDone,onCancel}){
 const scroll=useRef(null),timer=useRef(null);
 const [selected,setSelected]=useState(value??null);
 const items=[{value:null,label:'Not recorded'},...options];
 useEffect(()=>{const index=Math.max(0,items.findIndex(x=>x.value===value));scroll.current.scrollTop=index*44;return()=>clearTimeout(timer.current);},[]);
 useEffect(()=>{const key=e=>{if(e.key==='Escape')onCancel();};window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);},[onCancel]);
 function settle(){const index=Math.max(0,Math.min(items.length-1,Math.round(scroll.current.scrollTop/44)));setSelected(items[index].value);}
 return <div className="statWheelBackdrop" onClick={onCancel}><section className="statWheelDialog" role="dialog" aria-modal="true" aria-label={label} onClick={e=>e.stopPropagation()}><header><button type="button" onClick={onCancel}>Cancel</button><b>{label}</b><button type="button" autoFocus onClick={()=>{settle();const index=Math.max(0,Math.min(items.length-1,Math.round(scroll.current.scrollTop/44)));onDone(items[index].value);}}>Done</button></header><div className="statWheelFrame"><div ref={scroll} className="statWheelScroller" role="listbox" aria-label={label} onScroll={()=>{clearTimeout(timer.current);timer.current=setTimeout(settle,90);}}>{items.map(item=><button type="button" role="option" aria-selected={selected===item.value} key={String(item.value)} onClick={()=>{setSelected(item.value);onDone(item.value);}}>{item.label}</button>)}</div><div className="statWheelCentre" aria-hidden="true"/></div><small>Flick to move quickly · slow down to choose</small></section></div>;
}
function Choices({label,value,options,onChange}){
 return <fieldset className="statChoices"><legend>{label}</legend><div>{options.map(o=><button type="button" key={String(o.value)} aria-pressed={value===o.value} onClick={()=>onChange(value===o.value?null:o.value)}>{o.label}</button>)}</div></fieldset>;
}
export default function MyHoleStats({stats,hole,par,score,disabled=false}){
 const [open,setOpen]=useState(false),[wheel,setWheel]=useState(null),[more,setMore]=useState(false);
 if(!stats.enabled)return null;
 const data=stats.values[hole]||{},patch=change=>stats.patch(hole,change);
 const clubOptions=STAT_CLUBS.map(value=>({value,label:value}));
 const distances=Array.from({length:301},(_,value)=>({value,label:`${value} ft`}));
 const wheelField=(field,label,options,suffix='')=><button type="button" className="statWheelButton" onClick={()=>setWheel({field,label,options})}><small>{label}</small><b>{data[field]!=null?`${data[field]}${suffix}`:'Not recorded'}</b><span aria-hidden="true">↕</span></button>;
 return <details className="myHoleStats" open={open} onToggle={e=>setOpen(e.currentTarget.open)}><summary><b>My hole stats</b><span>Hole {hole}{data.putts!=null?` · ${data.putts} putts`:''}</span><strong aria-hidden="true">›</strong></summary>{open&&<div className="myHoleStatsBody"><div className="statsScoreLine"><span>{score===undefined?`Hole ${hole}`:<>Your score <b>{score===0?'N/R':score||'—'}</b></>} · Par {par}</span><small role="status">{stats.error|| (stats.pending?'Saving stats…':'Stats saved')}</small></div><fieldset disabled={disabled} className="statsFields">
  {par!==3&&<Choices label="Tee shot" value={data.teeShot} options={[{value:'fairway',label:'Fairway'},{value:'left',label:'Left'},{value:'right',label:'Right'},{value:'penalty',label:'Penalty'}]} onChange={teeShot=>patch({teeShot})}/>}
  <Choices label="Green in regulation" value={data.gir} options={[{value:true,label:'Yes'},{value:false,label:'No'}]} onChange={gir=>patch({gir})}/>
  <Choices label="Putts" value={data.putts} options={[0,1,2,3,4].map(value=>({value,label:String(value)}))} onChange={putts=>patch({putts})}/>
  <div className="statWheelGrid">{wheelField('teeClub','Tee club',clubOptions)}{wheelField('approachClub','Approach club',clubOptions)}{wheelField('firstPuttFeet','First putt distance',distances,' ft')}{wheelField('penalties','Penalty shots',Array.from({length:21},(_,value)=>({value,label:String(value)})))}</div>
  <button type="button" className="statsMore" onClick={()=>setMore(v=>!v)}>{more?'Hide note':'Add a note'}</button>{more&&<label>Hole note<textarea maxLength={500} value={data.note||''} placeholder="Remember this for next time…" onChange={e=>patch({note:e.target.value})}/></label>}
 </fieldset>{stats.error&&<button type="button" onClick={()=>{void stats.flush().catch(()=>{});}}>Retry stats save</button>}{disabled&&<small>Your submitted scorecard is read only.</small>}</div>}{wheel&&<StatWheel key={wheel.field} label={wheel.label} value={data[wheel.field]} options={wheel.options} onCancel={()=>setWheel(null)} onDone={value=>{patch({[wheel.field]:value});setWheel(null);}}/>}</details>;
}
