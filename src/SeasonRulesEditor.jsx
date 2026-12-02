import React,{useState} from 'react';
import {validateSeasonRules} from './seasonCompetition.js';
export default function SeasonRulesEditor({league,comps,state,disabled,onSave}){
 const [draft,setDraft]=useState(()=>structuredClone(league.seasonRules)),[error,setError]=useState('');
 const patch=change=>setDraft(d=>({...d,...change}));
 function save(){try{validateSeasonRules(draft,league,state);onSave(draft);setError('')}catch(e){setError(e.message)}}
 return <div className="card"><h3>QUALIFICATION & EVENT WEIGHTS</h3><fieldset disabled={disabled}>
 <label>Matchplay finale after the season<select value={draft.matchplayPlayoffSize||0} onChange={e=>patch({matchplayPlayoffSize:+e.target.value})}><option value="0">No matchplay finale</option>{[2,4,8,16,32,64].map(n=><option key={n} value={n}>Top {n} into knockout</option>)}</select></label>
 <label>Final event points multiplier<input type="number" min="0.1" max="100" step="0.1" value={draft.finalEventWeight||1} onChange={e=>patch({finalEventWeight:+e.target.value})}/></label>
 <label className="check"><input type="checkbox" checked={!!draft.cut} onChange={e=>patch({cut:e.target.checked?{afterRound:1,fieldSize:Math.min(10,league.memberIds.length),includeTies:true}:null})}/> Qualification cut</label>
 {draft.cut&&<><label>Cut after event<input type="number" min="1" max={(league.targetCompetitions||2)-1} value={draft.cut.afterRound} onChange={e=>patch({cut:{...draft.cut,afterRound:+e.target.value}})}/></label><label>Qualifying field size<input type="number" min="1" value={draft.cut.fieldSize} onChange={e=>patch({cut:{...draft.cut,fieldSize:+e.target.value}})}/></label><label className="check"><input type="checkbox" checked={draft.cut.includeTies} onChange={e=>patch({cut:{...draft.cut,includeTies:e.target.checked}})}/> Include ties at the cut</label></>}
 <h4>Progressive playoff fields</h4>{(draft.playoffs||[]).map((stage,i)=><div className="grid" key={i}><label>After event<input type="number" min="1" value={stage.afterRound} onChange={e=>patch({playoffs:draft.playoffs.map((s,j)=>j===i?{...s,afterRound:+e.target.value}:s)})}/></label><label>Keep leading entrants<input type="number" min="1" value={stage.fieldSize} onChange={e=>patch({playoffs:draft.playoffs.map((s,j)=>j===i?{...s,fieldSize:+e.target.value}:s)})}/></label><button className="secondary" onClick={()=>patch({playoffs:draft.playoffs.filter((_,j)=>j!==i)})}>REMOVE STAGE</button></div>)}
 <button className="secondary" onClick={()=>patch({playoffs:[...(draft.playoffs||[]),{afterRound:1,fieldSize:4}]})}>ADD PLAYOFF STAGE</button>
 <details><summary>Individual event points weights</summary>{comps.map(c=><label key={c.id}>{c.name}<input type="number" min="0.1" step="0.1" value={draft.eventWeights?.[c.id]||1} onChange={e=>patch({eventWeights:{...draft.eventWeights,[c.id]:+e.target.value}})}/></label>)}</details>
 <p className="muted">Cuts use complete, released results. GGC never changes the entrants of a round that has started. Stroke totals are never multiplied.</p><button className="primary" onClick={save}>SAVE QUALIFICATION RULES</button></fieldset>{error&&<p className="autherror" role="alert">{error}</p>}</div>;
}
