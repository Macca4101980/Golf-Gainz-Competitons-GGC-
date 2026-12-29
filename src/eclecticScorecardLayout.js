// Display only: never alter hole scores or bypass the existing visibility limit.
export function visibleEclecticHoles(result,visibleThrough=18,hiddenHoles=[]){
 return result.holes.map((hole,i)=>({...hole,n:i+1})).filter(hole=>hole.active&&hole.n<=visibleThrough&&!hiddenHoles.includes(hole.n));
}
export function eclecticScorecardNines(holes){
 return [
  {label:'Front nine',holes:holes.filter(h=>h.n<=9)},
  {label:'Back nine',holes:holes.filter(h=>h.n>9)}
 ].filter(nine=>nine.holes.length);
}
