// Hole numbers are physical course holes (back nine is 10–18).
export function competitionHoleNumbers(c){
 const length=Math.min(18,Math.max(1,c?.courseSnapshot?.tee?.holes?.length||18));
 return Array.from({length},(_,i)=>i+1).filter(n=>c?.holesMode==='front9'?n<=9:c?.holesMode==='back9'?n>=10:true);
}
export function configuredHiddenHoles(c){
 const e=c?.resultsEmbargo,active=competitionHoleNumbers(c),hidden=e?.hiddenHoles;
 if(Array.isArray(hidden)&&hidden.length&&hidden.every(n=>Number.isInteger(n)&&active.includes(n)))return [...new Set(hidden)].sort((a,b)=>a-b);
 if(e?.enabled){const through=Math.max(1,Math.min(17,Number(e.visibleThroughHole)||15));return active.filter(n=>n>through);}
 return active.slice(-Math.min(3,Math.max(0,active.length-1)));
}
export function publicVisibility(c,now=Date.now()){
 const e=c?.resultsEmbargo,release=Date.parse(e?.releaseAt),at=Date.parse(e?.provisionalAt);
 if(!e?.enabled)return {provisional:false,visibleThrough:18};
 if(e.provisionalAt&&!Number.isFinite(at))return {provisional:true,visibleThrough:0};
 if(!Number.isFinite(release)&&e.releaseMode!=='manual')return {provisional:true,visibleThrough:0};
 if(Number.isFinite(release)&&now>=release)return {provisional:false,visibleThrough:18};
 if(Number.isFinite(at)&&now<at)return {provisional:true,visibleThrough:0};
 const active=competitionHoleNumbers(c),hidden=e.hiddenHoles;
 // Explicit lists replace the legacy cutoff, for every format. Invalid
 // lists fail back to the conservative legacy cutoff rather than exposing holes.
 if(Array.isArray(hidden)&&hidden.length&&hidden.every(n=>Number.isInteger(n)&&active.includes(n))){
  const hiddenHoles=[...new Set(hidden)].sort((a,b)=>a-b);
  return {provisional:true,visibleThrough:active.every(n=>hiddenHoles.includes(n))?0:18,hiddenHoles};
 }
 const through=Math.max(1,Math.min(17,Number(e.visibleThroughHole)||15));
 return {provisional:true,visibleThrough:active.some(n=>n<=through)?through:0};
}
export function visibleHoleNumbers(c,visibility=publicVisibility(c)){
 return competitionHoleNumbers(c).filter(n=>n<=visibility.visibleThrough&&!(visibility.hiddenHoles||[]).includes(n));
}
export function visibilityDescription(c,v=publicVisibility(c)){
 if(!v.provisional)return 'Full scores';
 if(!v.visibleThrough)return 'Provisional scores are not yet available.';
 const hidden=competitionHoleNumbers(c).filter(n=>!visibleHoleNumbers(c,v).includes(n));
 return hidden.length?'Holes '+hidden.join(', ')+' hidden until release.':'Provisional scores';
}
