// Display only: never alter hole scores or bypass the existing visibility limit.
export function visibleEclecticHoles(result,visibleThrough=18){
 return result.holes.map((hole,i)=>({...hole,n:i+1})).filter(hole=>hole.active&&hole.n<=visibleThrough);
}
export function eclecticScorecardNines(holes){
 return [
  {label:'Front nine',holes:holes.filter(h=>h.n<=9)},
  {label:'Back nine',holes:holes.filter(h=>h.n>9)}
 ].filter(nine=>nine.holes.length);
}
