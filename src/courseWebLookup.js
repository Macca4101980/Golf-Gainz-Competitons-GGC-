import {courseFromScan} from './aiCardScan.js';
export function validCourseQuery(value){
 return typeof value==='string'&&value.trim().length>=2&&value.trim().length<=160&&!/[\x00-\x1f\x7f]/.test(value);
}
export function courseFromWeb(data,id){
 if(!data?.name?.trim()||!Array.isArray(data.sources))throw Error('No identifiable published scorecard was found.');
 const urls=[...new Set(data.sources.flatMap(s=>{try{const url=new URL(s);return url.protocol==='https:'&&!url.username&&!url.password&&url.hostname.includes('.')?[url.href]:[]}catch{return []}}))].slice(0,8);
 if(!urls.length)throw Error('No published source links found. Try another search or use your scorecard.');
 const course=courseFromScan(data,id);
 if(!course.tees.some(t=>t.holes.some(h=>h.par!==''||h.si!=='')))throw Error('No published hole-by-hole data found. Use a scorecard instead.');
 return {...course,source:'AI internet search',sourceUrls:urls,ocrReviewRequired:true};
}
export function apiCourseDraft(club,course,tee,id){
 const raw=Array.isArray(tee.holes)?tee.holes:Array.isArray(tee.scorecard)?tee.scorecard:Array.isArray(tee.hole_data)?tee.hole_data:[];
 const count=raw.length===9?9:18;
 const number=v=>v==null||v===''?null:Number(v);
 const name=String(course?.name||club?.name||'').trim();
 const draft=courseFromScan({name,holeCount:count,distanceUnit:'yards',tees:[{name:[tee.name||'Tee',tee.gender].filter(Boolean).join(' · '),rating:number(tee.course_rating??tee.rating),slope:number(tee.slope_rating??tee.slope),holes:raw.map((h,i)=>({n:number(h.hole_number??h.number??i+1),par:number(h.par),si:number(h.stroke_index??h.strokeIndex??h.si),yards:number(h.yardage??h.yards)}))}]},id);
 return {...draft,source:'UK Golf API',sourceCourseId:String(course?.id||'')};
}
