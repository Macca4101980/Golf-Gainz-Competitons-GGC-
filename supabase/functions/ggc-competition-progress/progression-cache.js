// Warm-instance cache only. Record versions, not client clocks, determine deltas.
export const recordKey = r => JSON.stringify([r.kind,r.record_id]);
export function mergeDelta(previous, delta) {
 const next=new Map(previous);
 for(const row of delta.removed)next.delete(recordKey(row));
 for(const row of delta.records)next.set(recordKey(row),row);
 return delta.order ? delta.order.map(key=>{const row=next.get(JSON.stringify(key));if(!row)throw Error('Incomplete progression delta');return row;}) : [...next.values()];
}
export function versionManifest(rows){return rows.map(({kind,record_id,version})=>({kind,record_id,version}));}
// Timed transitions include event endings, embargo release and fixture expiry.
// Conservative 15-minute safety refresh covers other time-dependent rules.
export function nextCheck(state, now) {
 let deadline=+now+15*60*1000;
 const visit=value=>{
  if(!value||typeof value!=='object')return;
  for(const [key,item] of Object.entries(value)){
   if(typeof item==='string'&&/^(ends|starts|.*At|.*Date)$/.test(key)){
    const ms=Date.parse(item);
    if(Number.isFinite(ms)&&ms>+now)deadline=Math.min(deadline,ms);
   } else if(typeof item==='object')visit(item);
  }
 };
 visit(state.comps);visit(state.leagues);
 return new Date(deadline).toISOString();
}
