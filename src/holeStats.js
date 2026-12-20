import {eclecticRoundNumber} from './eclectic.js';
import {activeEclecticDay} from './roundSchedule.js';

export const STAT_CLUBS=['Driver','3W','5W','7W','2H','3H','4H','5H','2i','3i','4i','5i','6i','7i','8i','9i','PW','AW','GW','SW','LW',...Array.from({length:21},(_,i)=>`${44+i}°`),'Other'];
export const STAT_FIELDS=['teeShot','gir','putts','penalties','teeClub','approachClub','firstPuttFeet','note'];
export function statsRoundKey(competition,card,now=Date.now()){
 if(competition.format!=='eclectic')return 'round-1';
 return activeEclecticDay(competition,now)?.id||`round-${eclecticRoundNumber(card||{})}`;
}
export function cleanStatsPatch(patch,hole){
 const out={};
 for(const [key,value] of Object.entries(patch)){
  if(hole===0){if(key==='tracking'&&typeof value==='boolean')out[key]=value;continue;}
  if(!STAT_FIELDS.includes(key))continue;
  if(value===null){out[key]=null;continue;}
  if(key==='teeShot'&&['fairway','left','right','penalty'].includes(value))out[key]=value;
  if(key==='gir'&&typeof value==='boolean')out[key]=value;
  if(['putts','penalties'].includes(key)&&Number.isInteger(value)&&value>=0&&value<=20)out[key]=value;
  if(key==='firstPuttFeet'&&Number.isInteger(value)&&value>=0&&value<=300)out[key]=value;
  if(['teeClub','approachClub'].includes(key)&&STAT_CLUBS.includes(value))out[key]=value;
  if(key==='note'&&typeof value==='string')out[key]=value.slice(0,500);
 }
 return out;
}

// Private stats use their own persistence queue; scorecards never carry these fields.
export function createHoleStatsStore({client,userId,playerId,competitionId,roundKey,storage,onChange=()=>{}}){
 const key=`ggc-private-stats:${userId}:${competitionId}:${roundKey}`;
 let pending={},values={},error='',active=true,chain=Promise.resolve();
 try{const cached=JSON.parse(storage?.getItem(key)||'{}');pending=cached.pending||{};values=cached.values||{};}catch{}
 const snapshot=()=>({key,values,pending,error});
 function emit(){try{storage?.setItem(key,JSON.stringify({pending,values}));}catch{}if(active)onChange(snapshot());}
 function patch(hole,change){const clean=cleanStatsPatch(change,hole);if(!Object.keys(clean).length)return;values={...values,[hole]:{...values[hole],...clean}};pending={...pending,[hole]:{...pending[hole],...clean}};error='';emit();}
 function flush(){chain=chain.catch(()=>{}).then(async()=>{
  if(!client||!userId||!playerId)return;
  for(const [hole,change] of Object.entries({...pending})){
   const response=await client.rpc('ggc_save_my_hole_stats',{p_competition_id:competitionId,p_round_key:roundKey,p_player_id:playerId,p_hole:Number(hole),p_patch:change});
   if(response.error){error='Stats not synced — saved on this device. Retry when connected.';emit();throw response.error;}
   const remaining={...pending[hole]};for(const [field,value] of Object.entries(change))if(remaining[field]===value)delete remaining[field];
   pending={...pending};if(Object.keys(remaining).length)pending[hole]=remaining;else delete pending[hole];
   values={...values,[hole]:{...(response.data||{}),...pending[hole]}};error='';emit();
  }
 }).catch(cause=>{error='Stats not synced — saved on this device. Retry when connected.';emit();throw cause;});return chain;}
 function load(){active=true;chain=chain.catch(()=>{}).then(async()=>{
  if(!client||!userId)return;
  const response=await client.from('ggc_my_hole_stats').select('hole_number,data').eq('user_id',userId).eq('competition_id',competitionId).eq('round_key',roundKey);
  if(response.error){error='Stats could not load. Your scores are unaffected.';emit();return;}
  const remote=Object.fromEntries((response.data||[]).map(r=>[r.hole_number,r.data]));
  values={...remote};for(const [hole,change] of Object.entries(pending))values[hole]={...values[hole],...change};emit();
 });return chain;}
 return {snapshot,patch,flush,load,dispose(){active=false;}};
}
