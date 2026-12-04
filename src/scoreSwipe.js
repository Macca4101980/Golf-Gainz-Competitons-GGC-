// A deliberate horizontal swipe must be distinct from vertical scorecard scrolling.
export function revealsScoreClear(dx,dy){
 return dx<=-55&&Math.abs(dx)>Math.abs(dy)*1.5;
}
