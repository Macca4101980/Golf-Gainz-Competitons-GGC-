import {courseEntryErrors,courseSelectable} from './courseEntry.js';
const normalize=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
export function searchGgcCourses(courses,query=''){
 const terms=normalize(query).split(/\s+/).filter(Boolean);
 return (courses||[]).filter(c=>courseSelectable(c)&&courseEntryErrors(c).length===0&&terms.every(t=>normalize([c.name,c.clubName,c.courseName,c.postcode,c.county].filter(Boolean).join(' ')).includes(t))).sort((a,b)=>a.name.localeCompare(b.name));
}
