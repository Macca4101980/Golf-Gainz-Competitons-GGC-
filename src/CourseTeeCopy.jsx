import React,{useState} from 'react';
import {canCopyTeeColumn} from './courseTeeCopy.js';
export default function CourseTeeCopy({course,teeIndex,field,onCopy}){
 const options=course.tees.map((t,i)=>({...t,index:i})).filter(t=>t.index!==teeIndex&&canCopyTeeColumn(course,t.index,field));
 const [source,setSource]=useState('');const selected=options.some(t=>String(t.index)===source)?source:String(options[0]?.index??'');
 const label=field==='par'?'pars':'SIs',target=course.tees[teeIndex].name||`Tee ${teeIndex+1}`;
 if(course.tees.length<2)return null;
 return <div className="courseTeeCopy">{options.length?<><label>Copy {label} to {target} from<select aria-label={`Copy ${label} to ${target} from`} value={selected} onChange={e=>setSource(e.target.value)}>{options.map(t=><option key={t.id||t.index} value={t.index}>{t.name||`Tee ${t.index+1}`}</option>)}</select></label><button type="button" className="secondary" onClick={()=>onCopy(Number(selected))}>COPY {label.toUpperCase()}</button><small>Replaces only this tee’s {label}. Choose this when that column is the same on the printed card.</small></>:<p>Complete another tee’s {label} first to copy them here.</p>}</div>;
}
