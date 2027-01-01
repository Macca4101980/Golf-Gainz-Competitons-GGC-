import {createClient} from 'npm:@supabase/supabase-js@2.105.0';
import {progressBuilderCompetitions} from './competitionProgression.js';
import {mergeDelta,recordKey,versionManifest,nextCheck} from './progression-cache.js';
let cache=new Map();
const json=(value:unknown,status=200)=>new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json'}});
Deno.serve(async req=>{
 if(req.method!=='POST')return json({error:'POST required'},405);
 const admin=createClient(Deno.env.get('SUPABASE_URL')||'',Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')||'',{auth:{persistSession:false,autoRefreshToken:false}});
 const supplied=req.headers.get('x-ggc-scheduler-secret')||'',{data:expected}=await admin.rpc('ggc_scheduler_secret');
 const a=new TextEncoder().encode(supplied),b=new TextEncoder().encode(typeof expected==='string'?expected:'');let diff=a.length^b.length;for(let i=0;i<Math.max(a.length,b.length);i++)diff|=(a[i]||0)^(b[i]||0);
 if(!a.length||diff)return json({error:'Unauthorized'},401);
 try{
  const base=cache;
  const {data:delta,error}=await admin.rpc('ggc_builder_progression_delta',{p_known:versionManifest([...base.values()])});if(error)throw error;
  if(delta.skip)return json({changed:0,skipped:true});
  const rows=mergeDelta(base,delta);
  cache=new Map(rows.map(row=>[recordKey(row),row]));
  const snapshot={records:rows,fingerprint:delta.fingerprint};
  const now=new Date();
  const state={players:[],courses:[],comps:[],cards:[],leagues:[],societies:[]};
  for(const row of snapshot.records)state[row.kind].push(structuredClone(row.data));
  const next=progressBuilderCompetitions(state,now),changes=[];
  for(const kind of ['leagues','comps'])for(const data of next[kind]){
   const original=snapshot.records.find(r=>r.kind===kind&&r.record_id===data.id);
   if(original&&JSON.stringify(original.data)===JSON.stringify(data))continue;
   const parent=next.leagues.find(l=>[data.leagueId,data.teamEventId,data.interClubSeriesId,data.matchplaySeriesId,data.id].includes(l.id));
   const owner=original?.owner_id||snapshot.records.find(r=>r.kind==='leagues'&&r.record_id===(parent?.interClubSeriesId||parent?.id))?.owner_id;
   if(!owner)throw Error('Missing originating record owner');
   changes.push({kind,id:data.id,data,owner_id:owner});
  }
  if(req.headers.get('x-ggc-dry-run')==='1')return json({dryRun:true,changed:changes.length,received:delta.records.length});
  if(!changes.length){
   const {error:ackError}=await admin.rpc('ggc_ack_builder_progression',{p_fingerprint:snapshot.fingerprint,p_next_check:nextCheck(state,now)});
   if(ackError)throw ackError;
   return json({changed:0});
  }
  const {error:writeError}=await admin.rpc('ggc_apply_builder_progression',{p_fingerprint:snapshot.fingerprint,p_changes:changes});
  if(writeError?.message?.includes('GGC_VERSION_CONFLICT'))return json({changed:0,retry:true},409);
  if(writeError)throw writeError;
  return json({changed:changes.length});
 }catch(error){console.error('GGC progression failure',error?.message||'unknown');return json({error:'Competition progression could not complete; existing scores are retained.'},500)}
});

