import React,{useEffect,useRef,useState} from 'react';
import {parseOcrValues,cleanOcrPixels,cleanOcrReading,findOcrRowBands,moveOcrCorner,hasFrontNineSubtotalRow,chooseOcrCell,ocrGlyphRects,chooseOcrDigits} from './courseOcr.js';
const names={par:'Pars',si:'Stroke Indexes',yards:'Yardages',rating:'Course Rating',slope:'Slope Rating'};
export default function CourseScanner({course,onApply,onClose,task,photo:sharedPhoto,onPhoto}){
 const [localPhoto,setLocalPhoto]=useState(null),[field,setField]=useState('par'),[teeIndex,setTeeIndex]=useState(0),[start,setStart]=useState(1),[amount,setAmount]=useState(9),[box,setBox]=useState({left:0,top:0,right:100,bottom:100}),[text,setText]=useState(''),[busy,setBusy]=useState(false),[progress,setProgress]=useState(''),[error,setError]=useState(''),[applied,setApplied]=useState('');
 const photo=onPhoto?sharedPhoto:localPhoto,setPhoto=onPhoto||setLocalPhoto;
 useEffect(()=>{if(task){setField(task.field);setTeeIndex(task.teeIndex);setStart(1);setAmount(Number(course.holeCount)===9?9:18)}},[task?.field,task?.teeIndex]);
 const legacyRef=useRef(null),workerRef=useRef(null),imageRef=useRef(null),mounted=useRef(true),scanId=useRef(0),dragRef=useRef(null);
 const count=Number(course.holeCount)===9?9:18,scalar=field==='rating'||field==='slope',expected=scalar?1:Math.min(amount,count-start+1),parsed=parseOcrValues(text,field,count);
 useEffect(()=>()=>{mounted.current=false;void legacyRef.current?.terminate();legacyRef.current=null;void workerRef.current?.terminate();workerRef.current=null},[]);
 useEffect(()=>()=>{if(!onPhoto&&photo?.url)URL.revokeObjectURL(photo.url)},[photo]);
 function choose(file){if(!file)return;if(!file.type.startsWith('image/')){setError('Choose a photograph or screenshot, such as JPG or PNG.');return}if(file.size>25*1024*1024){setError('Choose an image smaller than 25 MB.');return}setPhoto({url:URL.createObjectURL(file),name:file.name});setBox({left:0,top:0,right:100,bottom:100});setText('');setError('');}
 useEffect(()=>{setText('');setProgress('');setError('');setApplied('')},[field,start,expected,photo,box.left,box.top,box.right,box.bottom]);
 function dragCorner(event,edge){if(busy)return;event.preventDefault();event.stopPropagation();dragRef.current={edge,pointerId:event.pointerId};event.currentTarget.setPointerCapture(event.pointerId);}
 function moveCorner(event){if(!dragRef.current||busy)return;event.preventDefault();const r=imageRef.current.getBoundingClientRect(),edge=dragRef.current.edge;setBox(b=>moveOcrCorner(b,edge,(event.clientX-r.left)/r.width*100,(event.clientY-r.top)/r.height*100));}
 function stopCorner(event){if(dragRef.current?.pointerId===event.pointerId){dragRef.current=null;if(event.currentTarget.hasPointerCapture(event.pointerId))event.currentTarget.releasePointerCapture(event.pointerId)}}
 function keyCorner(event,edge){const d={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[event.key];if(!d)return;event.preventDefault();setBox(b=>moveOcrCorner(b,edge,(edge==='start'?b.left:b.right)+d[0],(edge==='start'?b.top:b.bottom)+d[1]));}
 async function scan(){const operation=++scanId.current;setBusy(true);setError('');setApplied('');setText('');try{
  const img=imageRef.current;if(!img?.naturalWidth)throw Error('This image could not be opened. Try a JPG, PNG or screenshot.');
  const x=img.naturalWidth*box.left/100,y=img.naturalHeight*box.top/100,w=img.naturalWidth*(box.right-box.left)/100,h=img.naturalHeight*(box.bottom-box.top)/100;
  if(w<5||h<5)throw Error('Select a larger area around the numbers.');
  const scale=Math.min(4,2200/Math.max(w,h)),canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(w*scale));canvas.height=Math.max(1,Math.round(h*scale));const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,x,y,w,h,0,0,canvas.width,canvas.height);const original=document.createElement('canvas');original.width=canvas.width;original.height=canvas.height;original.getContext('2d').drawImage(canvas,0,0);const pixels=ctx.getImageData(0,0,canvas.width,canvas.height);pixels.data.set(cleanOcrPixels(pixels.data,canvas.width,canvas.height));ctx.putImageData(pixels,0,0);
  if(!workerRef.current){setProgress('Loading scanner on this device…');const {createWorker}=await import('tesseract.js');const createdWorker=await createWorker('eng',1,{workerPath:new URL('/course-ocr/worker.min.js',location.origin).href,workerBlobURL:false,corePath:new URL('/course-ocr/core',location.origin).href,langPath:new URL('/course-ocr/lang',location.origin).href,logger:m=>{if(mounted.current)setProgress(m.status==='recognizing text'?`Reading numbers… ${Math.round(m.progress*100)}%`:'Preparing scanner…')}});if(!mounted.current||operation!==scanId.current){await createdWorker.terminate();return}workerRef.current=createdWorker;}
  const worker=workerRef.current;
  await worker.setParameters({tessedit_char_whitelist:scalar?'0123456789.':'0123456789',tessedit_pageseg_mode:scalar?7:6,user_defined_dpi:'300'});
  const detectedBands=findOcrRowBands(pixels.data,canvas.width,canvas.height);
  const bands=scalar?(detectedBands.length===1?detectedBands:[]):detectedBands;
  let reading='',layoutNote='';
  const skipSubtotal=hasFrontNineSubtotalRow(bands,field,expected);
  if(bands.length>=1&&bands.length<=24){
   const results=[];
   for(let index=0;index<bands.length;index++){
    if(skipSubtotal&&index===9){layoutNote='Front-nine subtotal row excluded. Check every hole reading against the card.';continue;}
    if(operation!==scanId.current||!mounted.current)return;
    setProgress(`Reading row ${index+1} of ${bands.length}…`);
    const band=bands[index];
    // Fit each number tightly before recognition. Wide empty cells make
    // single-word OCR mistake thin leading digits for table borders.
    let left=canvas.width,right=0,top=band.bottom,bottom=band.top;
    for(let yy=band.top;yy<band.bottom;yy++)for(let xx=Math.ceil(canvas.width*.08);xx<canvas.width*.92;xx++)if(pixels.data[(yy*canvas.width+xx)*4]<128){left=Math.min(left,xx);right=Math.max(right,xx);top=Math.min(top,yy);bottom=Math.max(bottom,yy)}
    if(right<left||bottom<top){results.push('?');continue;}
    const glyphWidth=right-left+1,glyphHeight=bottom-top+1,factor=64/glyphHeight,cell=document.createElement('canvas');cell.width=Math.ceil(glyphWidth*factor)+40;cell.height=104;const cellCtx=cell.getContext('2d');
    const read=async(source,mode)=>{cellCtx.fillStyle='#fff';cellCtx.fillRect(0,0,cell.width,cell.height);cellCtx.drawImage(source,left,top,glyphWidth,glyphHeight,20,20,glyphWidth*factor,64);await worker.setParameters({tessedit_pageseg_mode:mode});const {data}=await worker.recognize(cell);return data;};
    const cleaned=await read(canvas,7);
    const raw=await read(original,7);
    const a=cleaned.text.trim(),b=raw.text.trim(),valid=t=>t!==''&&parseOcrValues(t,field,count).invalid.length===0&&parseOcrValues(t,field,count).values.length===1;
    const subtotal=field==='par'&&bands.length===19&&index===9&&/^\d{2}$/.test(b)&&Number(b)>=27&&Number(b)<=54;
    let chosen=subtotal?b:chooseOcrCell(cleaned,raw,field,count);
    if(chosen==='?'&&field!=='rating'){
     let glyphs=ocrGlyphRects(pixels.data,canvas.width,canvas.height,band);
     // A blurred pair of leading 1s can remain one connected component.
     // Split at its ink valley and require the digit reader to recognise both.
     if(field==='slope'&&glyphs.length===2){const g=glyphs[0],gh=g.bottom-g.top+1,gw=g.right-g.left+1;if(gw>gh*.65){let split=-1,min=gh;for(let xx=Math.ceil(g.left+gw*.3);xx<g.left+gw*.7;xx++){let ink=0;for(let yy=g.top;yy<=g.bottom;yy++)if(pixels.data[(yy*canvas.width+xx)*4]<128)ink++;if(ink<min){min=ink;split=xx}}if(split>g.left&&min<gh*.5)glyphs=[{...g,right:split-1},{...g,left:split+1},glyphs[1]];}}

     if(glyphs.length&&glyphs.length<=4){
      if(!legacyRef.current){setProgress('Preparing digit reader on this device…');const {createWorker}=await import('tesseract.js');const legacy=await createWorker('eng',0,{workerPath:new URL('/course-ocr/worker.min.js',location.origin).href,workerBlobURL:false,corePath:new URL('/course-ocr/core',location.origin).href,langPath:new URL('/course-ocr/lang-legacy',location.origin).href,cachePath:'ggc-legacy-digits'});if(!mounted.current||operation!==scanId.current){await legacy.terminate();return}legacyRef.current=legacy;}
      await legacyRef.current.setParameters({tessedit_char_whitelist:'0123456789',tessedit_pageseg_mode:8});
      const digitReadings=[],rawDigits=[];
      for(const g of glyphs){if(!mounted.current||operation!==scanId.current)return;const digit=document.createElement('canvas'),height=g.bottom-g.top+1,scale=64/height;digit.width=Math.ceil((g.right-g.left+1)*scale)+40;digit.height=104;const dc=digit.getContext('2d');dc.fillStyle='#fff';dc.fillRect(0,0,digit.width,digit.height);dc.drawImage(canvas,g.left,g.top,g.right-g.left+1,height,20,20,(g.right-g.left+1)*scale,64);const {data}=await legacyRef.current.recognize(digit);digitReadings.push(data);dc.fillStyle='#fff';dc.fillRect(0,0,digit.width,digit.height);dc.drawImage(original,g.left,g.top,g.right-g.left+1,height,20,20,(g.right-g.left+1)*scale,64);const rawDigit=await legacyRef.current.recognize(digit);rawDigits.push(rawDigit.data);}
      const binary=chooseOcrDigits(digitReadings,field,count),grayscale=chooseOcrDigits(rawDigits,field,count);chosen=binary==='?'?grayscale:grayscale==='?'||binary===grayscale?binary:'?';
     }
    }
    results.push(chosen);
   }
   reading=results.join('\n');
  }else{
   const padded=document.createElement('canvas');padded.width=canvas.width+100;padded.height=canvas.height+80;const pad=padded.getContext('2d');pad.fillStyle='#fff';pad.fillRect(0,0,padded.width,padded.height);pad.drawImage(canvas,50,40);const {data}=await worker.recognize(padded);reading=scalar?(parseOcrValues(data.text,field,count).invalid.length?'?':data.text):data.text;
  }
  if(mounted.current&&operation===scanId.current){const result=cleanOcrReading(reading,field,expected);setText(result.text);setProgress(layoutNote||result.note||'Scan finished. Check every number against the image.');if(!result.text.trim())setError('No numbers found. Drag the circles closer around the values, or try a clearer photograph.');if(!scalar&&bands.length&&bands.length!==expected&&!(field==='par'&&expected===18&&bands.length===19))setError(`The selected area contains ${bands.length} rows; ${expected} values were requested. Adjust the box or choose the matching hole range, then scan again.`);}

 }catch(e){if(mounted.current&&operation===scanId.current)setError(e?.message||'The scan failed. Try another area or enter the values manually.')}finally{if(mounted.current&&operation===scanId.current)setBusy(false)}}
 function apply(){try{onApply({teeIndex,field,startHole:start,expected,text});setApplied(`${names[field]} filled into the draft. Check the card before saving.`);setError('')}catch(e){setError(e.message)}}
 return <section className="courseScanner"><h3>SCAN A SCORECARD</h3><p>Read a printed card on this device. Photos stay on this device; there are no per-scan fees. Clear, straight photographs work best.</p><p>Select a column of numbers, check the reading, then fill your course draft. Scan the front and back nine separately if needed.</p>
 <label className="primary courseAddImage">ADD IMAGE<input type="file" accept="image/*" disabled={busy} onChange={e=>choose(e.target.files?.[0])}/></label>
 <fieldset disabled={busy}><div className="grid">{!task&&<label>Tee<select value={teeIndex} onChange={e=>setTeeIndex(Number(e.target.value))}>{course.tees.map((t,i)=><option value={i} key={t.id}>{t.name||`Tee ${i+1}`}</option>)}</select></label>}<label>Read from photo<select value={field} onChange={e=>{setField(e.target.value);setText('')}}>{Object.entries(names).filter(([key])=>!task||(task.field==='rating'?['rating','slope'].includes(key):key===task.field)).map(([key,name])=><option value={key} key={key}>{name}</option>)}</select></label></div>
 {!scalar&&<div className="grid"><label>First hole<select value={start} onChange={e=>setStart(Number(e.target.value))}><option value={1}>Hole 1</option>{count===18&&<option value={10}>Hole 10</option>}</select></label><label>Values in this area<select value={expected} onChange={e=>setAmount(Number(e.target.value))}><option value={9}>{start===10?'Holes 10–18 (9 values)':'Holes 1–9 (9 values)'}</option>{count===18&&start===1&&<option value={18}>Holes 1–18 (18 values)</option>}</select></label></div>}
 {photo&&<><p><b>Drag the two green corner circles to fit the number column.</b> Include {expected} {scalar?'number':'numbers in hole order'}, without headings or totals.</p><div className="courseScanImage"><img ref={imageRef} src={photo.url} draggable={false} alt="Uploaded scorecard — drag the corner circles to select an area"/><span className="courseScanBox" style={{left:box.left+'%',top:box.top+'%',width:(box.right-box.left)+'%',height:(box.bottom-box.top)+'%'}}/>{['start','end'].map(edge=><button type="button" key={edge} disabled={busy} className="courseScanHandle" aria-label={edge==='start'?'Resize top-left crop corner':'Resize bottom-right crop corner'} style={{left:(edge==='start'?box.left:box.right)+'%',top:(edge==='start'?box.top:box.bottom)+'%'}} onPointerDown={e=>dragCorner(e,edge)} onPointerMove={moveCorner} onPointerUp={stopCorner} onPointerCancel={stopCorner} onKeyDown={e=>keyCorner(e,edge)}><span/></button>)}</div>
 <details><summary>Adjust selected area</summary><div className="grid">{['left','top','right','bottom'].map(edge=><label key={edge}>Crop {edge} (%)<input type="number" min="0" max="100" step="0.1" value={Math.round(box[edge]*10)/10} onChange={e=>setBox(b=>({...b,[edge]:Math.max(0,Math.min(100,Number(e.target.value)))}))}/></label>)}</div></details><button type="button" className="secondary" onClick={()=>{setBox({left:0,top:0,right:100,bottom:100});setText('')}}>RESET AREA</button><button type="button" className="primary" onClick={scan}>READ SELECTED AREA</button></>}
 </fieldset>{busy&&<><progress aria-label="Reading scorecard"/><button type="button" className="secondary" onClick={()=>{scanId.current++;void workerRef.current?.terminate();workerRef.current=null;void legacyRef.current?.terminate();legacyRef.current=null;setBusy(false);setProgress('Scan cancelled.')}}>CANCEL SCAN</button></>}{progress&&<p role="status">{progress}</p>}
 {photo&&!busy&&<><label>Readings — check and correct before applying<textarea rows={Math.min(10,expected+1)} value={text} onChange={e=>setText(e.target.value)} placeholder={scalar?'One number':'One number per line, in hole order'}/></label>{parsed.values.length===expected&&<div className="ocrHoleReadings">{text.trim().split(/[\s,;]+/).filter(Boolean).map((token,i)=><label key={i}>{scalar?names[field]:`Hole ${start+i}`}{field==='si'?<select aria-label={`Hole ${start+i} ${names[field]} reading`} className={parsed.invalid.includes(i)?'ocrUnclear':''} value={token} onChange={e=>{const values=text.trim().split(/[\s,;]+/).filter(Boolean);values[i]=e.target.value||'?';setText(values.join('\n'))}}>{(token==='?'||parsed.invalid.includes(i))&&<option value={token}>Check {token==='?'?'':token}</option>}<option value="">—</option>{Array.from({length:count},(_,n)=>n+1).filter(n=>String(n)===token||!parsed.values.some((v,j)=>j!==i&&v===n)).map(n=><option key={n} value={n}>{n}</option>)}</select>:<input aria-label={scalar?`${names[field]} reading`:`Hole ${start+i} ${names[field]} reading`} className={parsed.invalid.includes(i)?'ocrUnclear':''} value={token} inputMode={scalar?'decimal':'numeric'} onChange={e=>{const values=text.trim().split(/[\s,;]+/).filter(Boolean);values[i]=e.target.value||'?';setText(values.join('\n'))}}/>}</label>)}</div>}<p>{parsed.values.length}/{expected} readings{parsed.invalid.length?` · ${parsed.invalid.length} need correcting`:''}. Missing or extra numbers must be corrected so holes cannot shift.</p><button type="button" className="secondary" disabled={parsed.values.length!==expected||parsed.invalid.length>0} onClick={apply}>FILL {names[field].toUpperCase()} INTO DRAFT</button></>}
 {error&&<p role="alert">{error}</p>}{applied&&<p role="status">{applied}</p>}<button type="button" className="secondary" disabled={busy} onClick={onClose}>BACK TO COURSE CARD</button></section>;
}
