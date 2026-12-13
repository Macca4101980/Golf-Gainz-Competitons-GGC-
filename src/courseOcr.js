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
 const rows=[];
 for(let y=0;y<height;y++){let black=0;for(let x=0;x<width;x++)if(pixels[(y*width+x)*4]===0)black++;if(black>width*.7)rows.push(y);}
 for(const y of rows)for(let yy=Math.max(0,y-1);yy<=Math.min(height-1,y+1);yy++)for(let x=0;x<width;x++){const p=(yy*width+x)*4;pixels[p]=pixels[p+1]=pixels[p+2]=255;}
 return pixels;
}
