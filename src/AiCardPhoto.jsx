import React,{useState} from 'react';
import {Camera} from 'lucide-react';
import './aiCardScan.css';
async function photoData(file){
 if(!file||!file.type.startsWith('image/'))throw Error('Choose a photo.');
 const url=URL.createObjectURL(file);
 try{
  const img=new Image();img.src=url;await img.decode();
  const scale=Math.min(1,2200/Math.max(img.width,img.height));
  const canvas=document.createElement('canvas');canvas.width=Math.round(img.width*scale);canvas.height=Math.round(img.height*scale);
  const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);
  const data=canvas.toDataURL('image/jpeg',.88);
  if(data.length>3500000)throw Error('Photo is too large. Try photographing the card more closely.');
  return data;
 }finally{URL.revokeObjectURL(url);}
}
export default function AiCardPhoto({mode,token,competitionId,onResult,onClose,initialPhoto}){
 const [image,setImage]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[enhance,setEnhance]=useState(false);
 React.useEffect(()=>{let active=true;if(initialPhoto)fetch(initialPhoto).then(r=>r.blob()).then(photoData).then(data=>{if(active)setImage(data)}).catch(()=>{});return()=>{active=false}},[initialPhoto]);
 async function choose(e){setError('');setImage('');try{setImage(await photoData(e.target.files?.[0]))}catch(e){setError(e.message||'Cannot open photo.')}finally{e.target.value='';}}
 async function scan(){setBusy(true);setError('');try{
  let scanImage=image;if(enhance){const img=new Image();img.src=image;await img.decode();const canvas=document.createElement('canvas');canvas.width=img.width;canvas.height=img.height;const ctx=canvas.getContext('2d');ctx.filter='grayscale(1) contrast(1.35)';ctx.drawImage(img,0,0);scanImage=canvas.toDataURL('image/jpeg',.88);if(scanImage.length>3500000)throw Error('Enhanced photo is too large. Try the original.')}
  const r=await fetch('/api/scan-scorecard',{method:'POST',headers:{Authorization:'Bearer '+(token||''),'Content-Type':'application/json'},body:JSON.stringify({mode,image:scanImage,competitionId})});
  const j=await r.json().catch(()=>null);if(!j||typeof j!=='object')throw Error('AI scanning received an unexpected server response (HTTP '+r.status+'). Please retry or use manual entry.');if(!r.ok)throw Error(j.error||'AI scan failed.');
  onResult(j.data,image);
 }catch(e){setError(e.message||'Could not scan this photo.')}finally{setBusy(false)}}
 return <section className="aiCardPhoto"><h3>AI SCORECARD SCAN</h3><p>Photograph the whole card, including hole numbers and totals. Keep it flat and avoid glare.</p>
 <div className="aiPhotoActions"><label className="secondary aiPhotoButton"><Camera size={18}/> TAKE PHOTO<input type="file" accept="image/*" capture="environment" disabled={busy} onChange={choose}/></label><label className="secondary aiPhotoButton">UPLOAD PHOTO<input type="file" accept="image/*" disabled={busy} onChange={choose}/></label></div>
 {image&&<><img className="aiScanImage" style={enhance?{filter:"grayscale(1) contrast(1.35)"}:undefined} src={image} alt="Scorecard photo to be interpreted"/><label className="aiCheck"><input type="checkbox" checked={enhance} disabled={busy} onChange={e=>setEnhance(e.target.checked)}/> Enhance photo contrast (optional)</label></>}
 <p className="muted">This photo is sent to the AI service for interpretation. GGC does not save the photograph as a scorecard. Check every value before saving.</p>
 {error&&<p role="alert" className="autherror">{error}</p>}
 <button className="primary" disabled={!image||busy||!token} onClick={scan}>{busy?'READING SCORECARD…':'INTERPRET SCORECARD'}</button>
 {!token&&<p role="alert">Sign in to use AI scanning.</p>}
 <button className="secondary" disabled={busy} onClick={onClose}>CANCEL · MANUAL ENTRY</button></section>
}
