// Club cancellation convention: keep the configured best limit, with at least
// one non-counting round when two or more rounds remain. Other leagues keep
// their existing fixed-limit convention unless they explicitly opt in.
export function countingLimit(configured,available,policy='fixed'){
 const total=Math.max(0,Math.floor(Number(available)||0));
 const requested=Math.max(0,Math.floor(Number(configured)||0));
 if(requested===0)return total;
 const capacity=policy==='retain-one-discard'&&total>1?total-1:total;
 return Math.min(requested,capacity);
}
