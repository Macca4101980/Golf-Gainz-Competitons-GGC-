import React,{useState} from 'react';
import AiCardPhoto from './AiCardPhoto.jsx';
import {readScrambleScan,resolvedDrive,checkedScramble} from './aiScrambleScan.js';
import {scoreValue} from './aiCardScan.js';
import {groupScore} from './groupScoring.js';
import {effectiveMinimumDrives} from './groupRound.js';
export default function AiScrambleScan({token,competition,group,state,players,indexes,holesLength,onConfirm,onClose}){
 const [scan,setScan]=useState(null),[image,setImage]=useState(''),[checked,setChecked]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const update=fn=>{setScan(fn);setChecked(false);setError('')};
 if(!scan)return <AiCardPhoto mode="scramble" token={token} competitionId={competition.id} onClose={onClose} onResult={(data,photo)=>{setScan(readScrambleScan(data,indexes,players));setImage(photo)}}/>;
 const {columns,rows,printed}=scan;
 const counts=Object.fromEntries(players.map(p=>[p.id,rows.filter(r=>resolvedDrive(r,columns)===p.id).length]));
 const complete=rows.every(r=>scoreValue(r.gross)!=='');
 const preview=complete?groupScore({...group,teamGross:Array.from({length:holesLength},(_,i)=>rows.find(r=>r.index===i)?.gross??'')},competition,state):null;
 const minimum=Number(effectiveMinimumDrives(competition,group.id));
 async function open(){setBusy(true);setError('');try{await onConfirm(checkedScramble(scan,group,competition,state,indexes,holesLength));}catch(e){setError(e.message||'Could not open checked card.')}finally{setBusy(false)}}
 return <section className="aiCardPhoto"><h3>REVIEW SCRAMBLE CARD</h3><details><summary>View original photo</summary><img className="aiScanImage" src={image} alt="Original photographed team card"/></details><p>Match the written golfer names or initials, then check the single team gross and selected drive for every hole.</p>
 {columns.map((col,i)=><label key={i}>{col.label}<select value={col.playerId} onChange={e=>update(old=>({...old,columns:old.columns.map((c,j)=>i===j?{...c,playerId:e.target.value}:c)}))}><option value="">Unassigned</option>{players.map(p=><option key={p.id} value={p.id} disabled={columns.some((c,j)=>j!==i&&c.playerId===p.id)}>{p.name}</option>)}</select></label>)}
 {rows.map((r,i)=><div key={r.index} style={{display:'grid',gridTemplateColumns:'48px 65px minmax(0,1fr)',gap:8,alignItems:'center',marginBottom:8}}><b>H{r.index+1}</b><input aria-label={'Hole '+(r.index+1)+' gross'} inputMode="numeric" value={r.gross} placeholder="?" className={r.gross===''?'aiMissing':''} onChange={e=>update(old=>({...old,rows:old.rows.map((x,j)=>j===i?{...x,gross:e.target.value===''?'':scoreValue(Number(e.target.value))}:x)}))}/><select aria-label={'Hole '+(r.index+1)+' selected drive'} value={resolvedDrive(r,columns)} onChange={e=>update(old=>({...old,rows:old.rows.map((x,j)=>j===i?{...x,driveId:e.target.value}:x)}))}><option value="">Drive used?</option>{players.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></div>)}<small>Enter 0 only for a confirmed N/R. Missing or ambiguous values must be checked.</small>
 <div className="aiComputedTotals"><b>Selected drives · minimum {minimum} each</b>{players.map(p=>{const written=columns.find(c=>c.playerId===p.id)?.drives;return <p key={p.id}>{p.name}: {counts[p.id]}{counts[p.id]<minimum?' · below minimum':''}{written!==undefined&&written!==''?' · written '+written+(written===counts[p.id]?' (matches)':' (check)'):''}</p>})}{preview&&!preview.noReturn&&<><b>GGC: {preview.gross} gross · {preview.teamHandicap} handicap · {preview.net} net</b>{['gross','net'].filter(k=>printed[k]!=='').map(k=><p key={k}>{k}: written {printed[k]} · {preview[k]===printed[k]?'matches':'check — GGC calculates '+preview[k]}</p>)}</>}{preview?.noReturn&&<p>N/R: no valid net result.</p>}</div>
 <label className="aiCheck"><input type="checkbox" checked={checked} onChange={e=>setChecked(e.target.checked)}/> I checked every hole, drive and total against the photograph.</label>{error&&<p role="alert" className="autherror">{error}</p>}
 <button className="primary" disabled={!checked||busy} onClick={open}>{busy?'SAVING…':'OPEN CHECKED SCORECARD'}</button><small>Opens a saved draft for normal submission. Existing different scores and drives are never overwritten.</small>
 <button className="secondary" disabled={busy} onClick={()=>{setScan(null);setChecked(false)}}>RETAKE PHOTO</button><button className="secondary" disabled={busy} onClick={onClose}>CANCEL</button></section>;
}
