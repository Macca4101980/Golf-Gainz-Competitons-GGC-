export function parseOcrValues(text,field,count){
 const raw=String(text||'').trim().split(/[\s,;]+/).filter(Boolean);
 const values=raw.map(value=>/^\d+(?:\.\d+)?$/.test(value)?Number(value):null);
 const valid=n=>Number.isFinite(n)&&(field==='par'?Number.isInteger(n)&&n>=3&&n<=6:field==='si'?Number.isInteger(n)&&n>=1&&n<=count:field==='yards'?Number.isInteger(n)&&n>0&&n<=1000:field==='slope'?Number.isInteger(n)&&n>=55&&n<=155:n>0&&n<100);
 return {values,invalid:values.map((n,i)=>valid(n)&&!(field==='si'&&values.indexOf(n)!==i)?null:i).filter(n=>n!==null)};
}
export function applyCourseOcr(course,{teeIndex,field,startHole=1,expected,text}){
 const count=Number(course.holeCount)===9?9:18;
 const parsed=parseOcrValues(text,field,count);
 if(parsed.values.length!==expected||parsed.invalid.length)throw Error(`Check the scan: enter exactly ${expected} valid ${field==='si'?'Stroke Index':field} value${expected===1?'':'s'} before applying.`);
 if(!course.tees?.[teeIndex])throw Error('Choose a tee first.');
 if(['par','si','yards'].includes(field)&&(startHole<1||startHole+expected-1>count))throw Error('The selected holes are outside this course.');
 const tees=course.tees.map((t,i)=>i!==teeIndex?t:['rating','slope'].includes(field)?{...t,[field]:parsed.values[0]}:{...t,holes:t.holes.map(h=>h.n>=startHole&&h.n<startHole+expected?{...h,[field]:parsed.values[h.n-startHole]}:h)});
 if(field==='si'){const holes=tees[teeIndex].holes.filter(h=>h.n<=count);const duplicates=holes.filter(h=>h.si!==''&&h.si!=null&&holes.some(other=>other!==h&&Number(other.si)===Number(h.si)));if(duplicates.length)throw Error(`Duplicate Stroke Index: check holes ${duplicates.map(h=>h.n).join(', ')}. Each SI must be used once across the whole tee.`);}
 return {...course,tees,ocrReviewRequired:true,entryStatus:'draft'};
}
// Remove long grid lines after increasing contrast; recognition still requires review.
export function cleanOcrPixels(bytes,width,height){
 const pixels=new Uint8ClampedArray(bytes);
 let min=255,max=0;
 const gray=new Uint8Array(width*height);
 for(let i=0;i<gray.length;i++){const p=i*4;gray[i]=Math.round(.299*pixels[p]+.587*pixels[p+1]+.114*pixels[p+2]);min=Math.min(min,gray[i]);max=Math.max(max,gray[i]);}
 const threshold=min+(max-min)*.53;
 for(let i=0;i<gray.length;i++){const p=i*4,v=gray[i]>threshold?255:0;pixels[p]=pixels[p+1]=pixels[p+2]=v;pixels[p+3]=255;}
 let black=0;for(let i=0;i<gray.length;i++)if(pixels[i*4]===0)black++;
 if(black>gray.length*.6)for(let i=0;i<gray.length;i++){const p=i*4,v=255-pixels[p];pixels[p]=pixels[p+1]=pixels[p+2]=v;}
 // A narrow selected column often includes table borders. Remove long
 // vertical rules too, using the unchanged mask so cleanup is independent.
 const vertical=[];
 for(let x=0;x<width;x++){if(x>width*.2&&x<width*.8)continue;let ink=0;for(let y=0;y<height;y++)if(pixels[(y*width+x)*4]===0)ink++;if(ink>height*.6)vertical.push(x);}
 const rows=[];
 for(let y=0;y<height;y++){let black=0;for(let x=0;x<width;x++)if(pixels[(y*width+x)*4]===0)black++;if(black>width*.7)rows.push(y);}
 for(const y of rows)for(let yy=Math.max(0,y-1);yy<=Math.min(height-1,y+1);yy++)for(let x=0;x<width;x++){const p=(yy*width+x)*4;pixels[p]=pixels[p+1]=pixels[p+2]=255;}
 for(const x of vertical)for(let xx=Math.max(0,x-2);xx<=Math.min(width-1,x+2);xx++)for(let y=0;y<height;y++){const p=(y*width+xx)*4;pixels[p]=pixels[p+1]=pixels[p+2]=255;}
 return pixels;
}

export function cleanOcrReading(text,field,expected){
 const tokens=String(text||'').trim().split(/[\s,;]+/).filter(Boolean);
 // A front-nine subtotal between holes 9 and 10 is common in full-card
 // columns. Remove it only when the extra row and its position identify a subtotal; if every front-nine
 // value is readable, its sum must match too. Unreadable holes stay marked.
 if(field==='par'&&expected===18&&tokens.length===19){
  const nums=tokens.map(Number);
  if(nums[9]>=27&&nums[9]<=54&&(!nums.slice(0,9).every(Number.isFinite)||nums[9]===nums.slice(0,9).reduce((a,b)=>a+b,0))&&tokens.filter((_,i)=>i!==9).every(t=>t==='?'||Number.isInteger(Number(t))&&Number(t)>=3&&Number(t)<=6))return {text:tokens.filter((_,i)=>i!==9).join('\n'),note:'Front-nine subtotal excluded. Check all 18 hole values against the card.'};
 }
 if(field==='par'&&expected===9&&tokens.length>=18)return {text:tokens.join('\n'),note:'This area appears to contain both nines. Choose Holes 1–18 and scan again, or select only Holes 1–9.'};
 return {text:tokens.join('\n'),note:''};
}

export function findOcrRowBands(bytes,width,height){
 const left=Math.floor(width*.1),right=Math.ceil(width*.9),active=[];
 for(let y=0;y<height;y++){let ink=0;for(let x=left;x<right;x++)if(bytes[(y*width+x)*4]<128)ink++;if(ink>=Math.max(2,width*.015))active.push(y);}
 const bands=[];
 for(const y of active){const last=bands.at(-1);if(!last||y-last.bottom>Math.max(3,width*.012))bands.push({top:y,bottom:y});else last.bottom=y;}
 return bands.filter(b=>b.bottom-b.top>=Math.max(3,width*.015)).map(b=>({...b,top:Math.max(0,b.top-4),bottom:Math.min(height,b.bottom+5)}));
}
export function moveOcrCorner(box,edge,x,y){
 if(edge==='start')return {...box,left:Math.max(0,Math.min(box.right-1,x)),top:Math.max(0,Math.min(box.bottom-1,y))};
 return {...box,right:Math.max(box.left+1,Math.min(100,x)),bottom:Math.max(box.top+1,Math.min(100,y))};
}

export function hasFrontNineSubtotalRow(bands,field,expected){
 if(!['par','yards'].includes(field)||expected!==18||bands.length!==19)return false;
 const gaps=bands.slice(1).map((b,i)=>b.top-bands[i].bottom).filter((_,i)=>i!==9).sort((a,b)=>a-b);
 const normal=gaps[Math.floor(gaps.length/2)];
 return normal>0&&bands[10].top-bands[9].bottom>normal*1.4;
}

export function chooseOcrCell(cleaned,raw,field,count){
 const valid=result=>{const parsed=parseOcrValues(result.text.trim(),field,count);return result.confidence>=60&&parsed.values.length===1&&!parsed.invalid.length;};
 const a=cleaned.text.trim(),b=raw.text.trim(),safeA=valid(cleaned),safeB=valid(raw);
 return safeA&&safeB&&a!==b?'?':safeA?a:safeB?b:'?';
}

// Separate digit shapes so repeated 1s cannot collapse into one character.
export function ocrGlyphRects(bytes,width,height,band={top:0,bottom:height}){
 const active=[];
 for(let x=Math.ceil(width*.03);x<width*.97;x++){let ink=0;for(let y=band.top;y<band.bottom;y++)if(bytes[(y*width+x)*4]<128)ink++;if(ink>=Math.max(2,Math.ceil((band.bottom-band.top)*.15)))active.push(x);}
 const groups=[];for(const x of active){const last=groups.at(-1);if(!last||x-last.right>1)groups.push({left:x,right:x});else last.right=x;}
 return groups.map(g=>{let top=band.bottom,bottom=band.top,ink=0;for(let y=band.top;y<band.bottom;y++)for(let x=g.left;x<=g.right;x++)if(bytes[(y*width+x)*4]<128){top=Math.min(top,y);bottom=Math.max(bottom,y);ink++}return {...g,top,bottom,ink}}).filter(g=>g.ink>=6&&g.right-g.left>=1&&g.bottom-g.top>=2);
}
export function chooseOcrDigits(results,field,count){
 results=results.map(r=>({...r,text:r.text.trim().replace(/^[Il]$/,'1').replace(/^B$/,'8')}));
 if(!results.length||results.length>4||results.some(r=>r.confidence<60||!/^\d$/.test(r.text.trim())))return '?';
 const text=results.map(r=>r.text.trim()).join(''),parsed=parseOcrValues(text,field,count);
 return parsed.values.length===1&&!parsed.invalid.length?text:'?';
}

// Numeric font 1s can be rejected as letters by OCR. Accept only a narrow,
// dense vertical glyph, and never override a confident different digit.
export function recoverNarrowOne(glyph,reading){
 const text=reading.text.trim(),width=glyph.right-glyph.left+1,height=glyph.bottom-glyph.top+1;
 if(reading.confidence>=60&&/^\d$/.test(text)&&text!=='1')return reading;
 return width/height<=.4&&glyph.ink/(width*height)>=.65?{...reading,text:'1',confidence:Math.max(80,reading.confidence)}:reading;
}
export function reconcileOcrGlyphs(primary,alternative,field,glyphCount){
 if(alternative==='?')return primary;if(primary==='?'||primary===alternative)return alternative;
 // Recognition of every printed glyph can recover a dropped leading 1;
 // do not derive a value from which SIs happen to be unused.
 if(field==='si'&&alternative.length===glyphCount&&primary.length<glyphCount&&alternative.endsWith(primary))return alternative;
 return '?';
}

// A printed 8 has two enclosed counters. This is an image-shape check,
// independent of the list of remaining Stroke Index values.
export function isClosedEight(bytes,width,glyph,threshold=128){
 const w=glyph.right-glyph.left+1,h=glyph.bottom-glyph.top+1;
 if(w/h<.4||w/h>1.1)return false;
 const seen=new Uint8Array(w*h),holes=[];
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const start=y*w+x;if(seen[start]||bytes[((glyph.top+y)*width+glyph.left+x)*4]<threshold)continue;
  const stack=[start];seen[start]=1;let touches=false,size=0,totalY=0;
  while(stack.length){const pos=stack.pop(),cx=pos%w,cy=Math.floor(pos/w);size++;totalY+=cy;if(cx===0||cx===w-1||cy===0||cy===h-1)touches=true;
   for(const [nx,ny] of [[cx-1,cy],[cx+1,cy],[cx,cy-1],[cx,cy+1]])if(nx>=0&&nx<w&&ny>=0&&ny<h){const n=ny*w+nx;if(!seen[n]&&bytes[((glyph.top+ny)*width+glyph.left+nx)*4]>=threshold){seen[n]=1;stack.push(n)}}
  }
  if(!touches&&size>=Math.max(3,w*h*.015))holes.push(totalY/size);
 }
 holes.sort((a,b)=>a-b);return holes.length===2&&holes[0]<h*.55&&holes[1]>h*.45&&holes[1]-holes[0]>h*.2;
}
