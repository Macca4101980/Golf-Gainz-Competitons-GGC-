// Treat AI output as untrusted observations, never as an authoritative score.
const text=(v,max=120)=>typeof v==='string'?v.trim().slice(0,max):'';
const numeric=(v,min,max,integer=true)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max&&(!integer||Number.isInteger(v))?v:'';
export function courseFromScan(data,id){
 const count=data?.holeCount===9?9:data?.holeCount===18?18:null;
 if(!count||!Array.isArray(data?.tees)||!data.tees.length||data.tees.length>12)throw Error('Could not identify the course length and tees. Retake the photo, or use manual entry.');
 const name=text(data.name);
 return {id:id(),name,clubName:name,courseName:'',holeCount:count,distanceUnit:['metres','yards'].includes(data.distanceUnit)?data.distanceUnit:'',distancesRequired:false,entryStatus:'draft',ocrReviewRequired:true,
  tees:data.tees.map(t=>({id:id(),name:text(t?.name),rating:numeric(t?.rating,1,100,false),slope:numeric(t?.slope,55,155),parsConfirmed:false,holes:Array.from({length:count},(_,i)=>{
   const matches=Array.isArray(t?.holes)?t.holes.filter(h=>h?.n===i+1):[];
   const h=matches.length===1?matches[0]:{};
   return {n:i+1,par:numeric(h.par,3,6),si:numeric(h.si,1,count),yards:numeric(h.yards,1,1000)};
  })}))};
}
export function scoreValue(v){
 if(v==='NR'||v==='N/R'||v===0)return 0;
 return numeric(v,1,99);
}
export function rowsFromScan(data,indexes){
 if(!Array.isArray(data?.columns)||!data.columns.length||data.columns.length>4)throw Error('Could not identify the golfer score columns. Retake the photo or enter scores manually.');
 return data.columns.map((col,i)=>({label:text(col?.label)||'Column '+(i+1),printed:{gross:numeric(col?.gross,0,999),net:numeric(col?.net,-99,999),points:numeric(col?.points,0,999)},scores:indexes.map(index=>{
  const matches=Array.isArray(col?.holes)?col.holes.filter(h=>h?.n===index+1):[];
  return matches.length===1?scoreValue(matches[0].gross):'';
 })}));
}
export function checkedScores(rows,ids,indexes,holesLength){
 if(rows.length!==ids.length||new Set(rows.map(r=>r.playerId)).size!==ids.length||rows.some(r=>!ids.includes(r.playerId)))throw Error('Assign each selected golfer to exactly one score column.');
 const out={};
 for(const r of rows){
  if(r.scores.length!==indexes.length||r.scores.some(v=>scoreValue(v)===''))throw Error('Check every hole. Use N/R only for an explicit no return.');
  const gross=Array(holesLength).fill('');
  indexes.forEach((index,i)=>{gross[index]=scoreValue(r.scores[i])});
  out[r.playerId]=gross;
 }
 return out;
}
export const scanFormats=new Set(['stableford','stroke','gross-stroke','eclectic','4bbb','4bbb-stableford','4bbb-stroke','aggregate-stableford','aggregate-stroke','multiplier-stableford','blind-pairs','aggregate-pairs','modified-stableford','waltz','max-score','par-bogey']);
