import './courseEntry.css';
import CourseScanner from './CourseScanner.jsx';
import CourseReference from './CourseReference.jsx';
import CourseTeeCopy from './CourseTeeCopy.jsx';
import {copyTeeColumn} from './courseTeeCopy.js';
import {applyCourseOcr} from './courseOcr.js';
import React,{useState,useEffect,useRef} from 'react';
import {courseEntryErrors,availableStrokeIndexes,courseHoleCount} from './courseEntry.js';
const id=()=>crypto.randomUUID();
const blankTee=()=>({id:id(),name:'',rating:'',slope:'',holes:Array.from({length:18},(_,i)=>({n:i+1,par:4,si:'',yards:''}))});
export default function CourseEditor({course,onSave,onClose,allowScanner=true}){
 const [value,setValue]=useState(()=>{const initial=course?structuredClone(course):{id:id(),name:'',clubName:'',courseName:''};return {...initial,holeCount:courseHoleCount(initial),tees:initial.tees?.length?initial.tees.map(t=>({...t,holes:Array.from({length:18},(_,i)=>{const h=t.holes?.find(h=>Number(h.n)===i+1);return h?{...h}: {n:i+1,par:4,si:'',yards:''}})})):[blankTee()]}});
 const teeWorkspaceRef=useRef(null);
 const [scanOpen,setScanOpen]=useState(false),[step,setStep]=useState(0),[yardages,setYardages]=useState(null),[photo,setPhoto]=useState(null);
 useEffect(()=>()=>{if(photo?.url)URL.revokeObjectURL(photo.url)},[photo]);
 const stages=[{title:'Name your course',kind:'name'},{title:'Select 9 or 18 holes',kind:'length'},{title:'Tees, Course Rating & Slope',kind:'tees'},...value.tees.map((t,i)=>({title:`${t.name||`Tee ${i+1}`} · Pars`,kind:'par',teeIndex:i})),...value.tees.map((t,i)=>({title:`${t.name||`Tee ${i+1}`} · Stroke Indexes`,kind:'si',teeIndex:i})),{title:'Add yardages?',kind:'optional'},...(yardages?value.tees.map((t,i)=>({title:`${t.name||`Tee ${i+1}`} · Yardages`,kind:'yards',teeIndex:i})):[]),{title:'Review and save',kind:'review'}];
 useEffect(()=>{const frame=requestAnimationFrame(()=>teeWorkspaceRef.current?.scrollIntoView({block:'start',behavior:'instant'}));return()=>cancelAnimationFrame(frame)},[step,photo?.url]);
 const stage=stages[Math.min(step,stages.length-1)],review=stage.kind==='review';
 function go(next){if(next>step){let issue='';if(stage.kind==='name'&&!value.name.trim())issue='Enter the course name, or save a draft to continue later.';if(stage.kind==='tees'&&value.tees.some((t,i)=>!t.name.trim()||value.tees.some((o,j)=>j!==i&&o.name.trim().toLowerCase()===t.name.trim().toLowerCase())))issue='Give each tee a different name.';if(issue){setMessage(issue);return}}setStep(Math.max(0,Math.min(stages.length-1,next)));setScanOpen(false);setMessage('')}
 function applyScan(scan){setValue(applyCourseOcr(value,scan));}
 function copyColumn(sourceIndex,targetIndex,field){try{setValue(copyTeeColumn(value,sourceIndex,targetIndex,field));setMessage(`${field==='par'?'Pars':'SIs'} copied from ${value.tees[sourceIndex].name||'source tee'} to ${value.tees[targetIndex].name||'this tee'}. Check against the printed card.`)}catch(e){setMessage(e.message)}}


 const [busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const count=courseHoleCount(value);
 const errors=courseEntryErrors(value);
 function teeChange(i,patch){setValue(v=>({...v,tees:v.tees.map((t,j)=>i===j?{...t,...patch}:t)}));}
 async function save(){setBusy(true);setMessage('');try{await onSave({...value,tees:value.tees.map(t=>({...t,rating:t.rating===''?'':Number(t.rating),slope:t.slope===''?'':Number(t.slope),yards:t.holes.slice(0,count).reduce((sum,h)=>sum+(Number(h.yards)||0),0)||undefined,holes:t.holes.slice(0,count).map(h=>({...h,...(h.yards===''?{yards:undefined}:{yards:h.yards==null?undefined:Number(h.yards)})}))})),updatedAt:new Date().toISOString(),entryStatus:!review||errors.length?'draft':'complete'});setMessage(!review||errors.length?'Draft saved. Complete the items below before this course can be selected.':'Course saved and available for selection.');}catch(e){setMessage('Save failed. Your entries are still here; please retry.')}finally{setBusy(false)}}
 return <section className="card courseEditor"><h3>{course?'EDIT COURSE & TEES':'NEW COURSE SCORECARD'}</h3>
 <p role="status">Step {step+1} of {stages.length} · {stage.title}</p><progress aria-label="Course entry progress" value={step+1} max={stages.length}/>
 <div className={stage.kind==='tees'?'courseTeeWorkspace':undefined} ref={stage.kind==='tees'?teeWorkspaceRef:null}>
 {!scanOpen&&(stage.kind==='tees'||review||['par','si','yards'].includes(stage.kind))&&<CourseReference photo={photo} onPhoto={setPhoto}/>}
 {stage.kind==='tees'&&<p>Enter each tee name, Course Rating and Slope using the image above as a reference. These values are entered manually.</p>}
 {allowScanner&&['par','si','yards'].includes(stage.kind)&&<><p>Enter the values below, or select the matching area of your scorecard to scan it.</p><button type="button" className="primary" onClick={()=>setScanOpen(v=>!v)}>{scanOpen?'HIDE SCANNER':'SCAN FROM IMAGE · BETA'}</button></>}
 {scanOpen&&<CourseScanner course={value} task={{field:stage.kind,teeIndex:stage.teeIndex}} photo={photo} onPhoto={setPhoto} onApply={applyScan} onClose={()=>setScanOpen(false)}/>}
 {(stage.kind==='name'||review)&&<>
 <label>Club / course name<input value={value.clubName??value.name} onChange={e=>setValue(v=>({...v,clubName:e.target.value,name:[e.target.value,v.courseName].filter(Boolean).join(' - ')}))}/></label>
 </>}
 {(stage.kind==='length'||review)&&<><label>Number of holes<select value={count} onChange={e=>setValue(v=>({...v,holeCount:Number(e.target.value),tees:v.tees.map(t=>({...t,rating:'',slope:''}))}))}><option value={18}>18 holes</option><option value={9}>9 holes only</option></select></label><small>When changing the course length, enter the published rating and slope for that length. A 9-hole card uses SI 1–9.</small>
 </>}
 {(stage.kind==='name'||review)&&<><label>Additional course name (optional)<input placeholder="e.g. Cathedral course" value={value.courseName||''} onChange={e=>setValue(v=>({...v,courseName:e.target.value,name:[v.clubName??v.name,e.target.value].filter(Boolean).join(' - ')}))}/></label>
 </>}
 {stage.kind==='optional'&&<div><p>Would you like to add distances for each tee?</p><button className="primary" onClick={()=>{setYardages(true);setStep(step+1)}}>YES · ADD YARDAGES</button><button className="secondary" onClick={()=>{setYardages(false);setStep(step+1)}}>NO · SKIP YARDAGES</button></div>}
 <div className={stage.kind==='tees'?'courseTeeFields':undefined}>
 {stage.kind==='tees'&&<label>How many tees?<select value={value.tees.length} onChange={e=>setValue(v=>({...v,tees:Array.from({length:Number(e.target.value)},(_,i)=>v.tees[i]||{...blankTee(),name:['White','Yellow','Red','Blue','Black','Green'][i]||'',holes:v.tees[0].holes.map(h=>({...h,si:'',yards:''}))})}))}>{[1,2,3,4,5,6].map(n=><option key={n} value={n}>{n}</option>)}</select></label>}
 {value.tees.map((t,i)=>(review||stage.kind==='tees'||i===stage.teeIndex)&&<section className="card" key={t.id}><h3>{t.name||`Tee ${i+1}`}</h3><div className="teeDetailsGrid">{(review||stage.kind==='tees')&&<label className="teeNameField">Tee name<input placeholder="e.g. Yellow" value={t.name} onChange={e=>teeChange(i,{name:e.target.value})}/></label>}{(review||stage.kind==='tees')&&<><label>{count===9?'9-hole Course Rating':'Course Rating'}<input aria-label={`${t.name||`Tee ${i+1}`} Course Rating`} type="number" step="0.1" value={t.rating} onChange={e=>teeChange(i,{rating:e.target.value})}/></label><label>Slope<input aria-label={`${t.name||`Tee ${i+1}`} Slope`} type="number" min="55" max="155" value={t.slope} onChange={e=>teeChange(i,{slope:e.target.value})}/></label></>}</div>
 {(review||stage.kind==='par')&&<CourseTeeCopy key={`par-${t.id}`} course={value} teeIndex={i} field="par" onCopy={source=>copyColumn(source,i,'par')}/>}
 {(review||stage.kind==='si')&&<CourseTeeCopy key={`si-${t.id}`} course={value} teeIndex={i} field="si" onCopy={source=>copyColumn(source,i,'si')}/>}
 {(review||['par','si','yards'].includes(stage.kind))&&<><table style={{width:'100%',tableLayout:'fixed'}}><thead><tr><th>Hole</th>{(review||stage.kind==='par')&&<th>Par</th>}{(review||stage.kind==='si')&&<th>SI</th>}{(review||stage.kind==='yards')&&<th>Yards*</th>}</tr></thead><tbody>{t.holes.slice(0,count).map((h,j)=><tr key={h.n}><th>{h.n}</th>{(review||stage.kind==='par')&&<td><select aria-label={`${t.name||'Tee'} hole ${h.n} par`} value={h.par} onChange={e=>teeChange(i,{holes:t.holes.map((x,k)=>k===j?{...x,par:Number(e.target.value)}:x)})}>{h.par===''&&<option value="">—</option>}{[3,4,5,6].map(n=><option key={n}>{n}</option>)}</select></td>}{(review||stage.kind==='si')&&<td><select aria-label={`${t.name||'Tee'} hole ${h.n} Stroke Index`} value={h.si} onChange={e=>teeChange(i,{holes:t.holes.map((x,k)=>k===j?{...x,si:e.target.value===''?'':Number(e.target.value)}:x)})}><option value="">—</option>{availableStrokeIndexes(t.holes,j,count).map(n=><option key={n}>{n}</option>)}</select></td>}{(review||stage.kind==='yards')&&<td><input aria-label={`${t.name||'Tee'} hole ${h.n} yards`} type="number" min="1" value={h.yards??''} onChange={e=>teeChange(i,{holes:t.holes.map((x,k)=>k===j?{...x,yards:e.target.value}:x)})}/></td>}</tr>)}</tbody></table><small>* Yardage optional. Par {t.holes.slice(0,count).reduce((s,h)=>s+Number(h.par||0),0)} · {t.holes.slice(0,count).filter(h=>h.si).length}/{count} SIs entered.</small></>}
 {stage.kind==='tees'&&value.tees.length>1&&<button className="secondary" onClick={()=>setValue(v=>({...v,tees:v.tees.filter((_,j)=>j!==i)}))}>REMOVE TEE</button>}</section>)}
 {stage.kind==='tees'&&<><button className="secondary" onClick={()=>setValue(v=>({...v,tees:[...v.tees,{...blankTee(),holes:v.tees[0].holes.map(h=>({...h,si:'',yards:''}))}]}))}>ADD ANOTHER TEE</button><small>Choose a name for each tee, such as White, Yellow or Red.</small></>}
 </div></div>
 {review&&value.ocrReviewRequired&&<label className="courseOcrReview"><input type="checkbox" checked={false} onChange={e=>{if(e.target.checked)setValue(v=>({...v,ocrReviewRequired:false}))}}/> I have checked the scanned values against the original scorecard.</label>}
 {(review||message.startsWith('Draft saved'))&&errors.length>0&&<details open={message.startsWith('Draft saved')||undefined}><summary>Incomplete — {errors.length} items to check</summary><ul>{errors.map((e,i)=><li key={i}>{e}</li>)}</ul></details>}
 {message&&<p role="status">{message}</p>}<div className="grid">{step>0&&<button className="secondary" disabled={busy} onClick={()=>go(step-1)}>BACK</button>}{!review&&stage.kind!=='optional'&&<button className="primary" disabled={busy} onClick={()=>go(step+1)}>NEXT</button>}</div><button className={review?"primary":"secondary"} disabled={busy} onClick={save}>{busy?'SAVING…':!review||errors.length?'SAVE DRAFT':'SAVE COURSE'}</button><button className="secondary" disabled={busy} onClick={onClose}>CLOSE</button></section>;
}
