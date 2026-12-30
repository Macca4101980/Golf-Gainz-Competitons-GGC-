export const courseHoleCount=course=>Number(course?.holeCount)===9||(!course?.holeCount&&course?.tees?.length&&course.tees.every(t=>t.holes?.length===9))?9:18;
// An unrated tee is an explicit user choice, never an inferred official rating.
export function withPracticeRating(tee,count=18){
 if(!tee?.unrated)return tee;
 const holes=(tee.holes||[]).slice(0,count);
 const valid=holes.length===count&&holes.every(h=>Number.isInteger(Number(h.par))&&Number(h.par)>=3&&Number(h.par)<=6);
 return {...tee,rating:valid?holes.reduce((sum,h)=>sum+Number(h.par),0):'',slope:113};
}
export function teeEntryErrors(tee,count=18) {
 tee=withPracticeRating(tee,count);
 const errors=[];
 if(!String(tee?.name||'').trim())errors.push('Tee name');
 if(!(Number(tee?.rating)>0))errors.push('Course Rating');
 if(!(Number(tee?.slope)>=55&&Number(tee?.slope)<=155))errors.push('Slope (55–155)');
 const holes=(tee?.holes||[]).slice(0,count);
 for(let n=1;n<=count;n++){
  const h=holes.find(h=>Number(h.n)===n);
  if(!h||!Number.isInteger(Number(h.par))||h.par<3||h.par>6)errors.push(`Hole ${n}: par`);
  if(!h||!Number.isInteger(Number(h.si))||h.si<1||h.si>count)errors.push(`Hole ${n}: Stroke Index`);
  else if(holes.some(other=>other!==h&&Number(other.si)===Number(h.si)))errors.push(`Hole ${n}: duplicate SI ${h.si}`);
  if(h?.yards!==''&&h?.yards!=null&&!(Number(h.yards)>0))errors.push(`Hole ${n}: yardage`);
 }
 return errors;
}
export function courseEntryErrors(course){
 const errors=[];
 if(course?.distanceUnit===''&&course?.tees?.some(t=>t.holes?.some(h=>Number(h.yards)>0)))errors.push('Select the printed distance units');
 if(course?.ocrReviewRequired)errors.push('Review scanned values against the original scorecard');
 if(!String(course?.name||'').trim())errors.push('Course name');
 if(!course?.tees?.length)errors.push('Add at least one tee');
 for(const [i,t] of (course?.tees||[]).entries()){
  if(course.distancesRequired)for(let n=1;n<=courseHoleCount(course);n++){const h=t.holes?.find(h=>Number(h.n)===n);if(!(Number(h?.yards)>0))errors.push(`${t.name||`Tee ${i+1}`}: Hole ${n}: distance (${course.distanceUnit==='metres'?'metres':'yards'})`);}
  errors.push(...teeEntryErrors(t,courseHoleCount(course)).map(e=>`${t.name||`Tee ${i+1}`}: ${e}`));
  if(course.tees.some((o,j)=>j!==i&&o.name?.trim().toLowerCase()===t.name?.trim().toLowerCase()))errors.push(`Tee ${i+1}: duplicate tee name`);
 }
 return errors;
}
// Only manually saved drafts are excluded; historical courses retain their existing behaviour.
export const courseSelectable=c=>c?.entryStatus!=='draft';
export function availableStrokeIndexes(holes,index,count=18){return Array.from({length:count},(_,i)=>i+1).filter(si=>!holes.slice(0,count).some((h,i)=>i!==index&&Number(h.si)===si));}
