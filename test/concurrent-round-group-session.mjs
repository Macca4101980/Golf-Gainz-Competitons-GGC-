import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {createClient} from '@supabase/supabase-js';
import {createRecordStore} from '../src/recordStore.js';
import {createRecordSaveCoordinator} from '../src/recordSaveCoordinator.js';
const fixtures=JSON.parse(readFileSync(process.env.GGC_QA_CREDENTIALS_FILE,'utf8'));
const key=process.env.GGC_QA_PUBLISHABLE_KEY;
const url=process.env.GGC_QA_URL,compId=process.env.GGC_QA_COMP_ID;
assert.equal(url,'https://omgnfrybqiqgxnpwgfol.supabase.co','Only the isolated test project is permitted');
assert.ok(compId?.startsWith('rgqa-'),'Only synthetic QA competitions are permitted');
assert.equal(fixtures.length,6);
const client=()=>createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
async function login(f){const c=client();const {error}=await c.auth.signInWithPassword({email:f.email,password:f.password});if(error)throw Error('QA auth: '+error.message);return c;}
const sessions=await Promise.all(fixtures.map(login));
console.log('Signed in',sessions.length,'separate real authenticated QA sessions');
const stores=sessions.map(createRecordStore);
const baselines=await Promise.all(stores.map(s=>s.load('comps',compId)));
assert.ok(baselines.every(x=>x.roundGroups.length===6));
const coordinators=stores.map((s,i)=>{const c=createRecordSaveCoordinator(s);c.initialize({comps:[baselines[i]],cards:[],audit:[]});return c});
const snapshots=baselines.map(c=>({comps:[c],cards:[],audit:[]}));
const start=Date.now();
for(let hole=0;hole<18;hole++){
 for(let i=0;i<6;i++){
  const g=snapshots[i].comps[0].roundGroups.find(g=>g.id==='team-'+i);
  g.teamGross[hole]=3+(hole+i)%4;g.selectedDrivePlayerIds[hole]=g.playerIds[hole%2];
  g.updatedAt=new Date().toISOString();
 }
 await Promise.all(coordinators.map((c,i)=>c.enqueue(snapshots[i])));
 console.log('Concurrent hole',hole+1,'saved by all 6');
}
for(let i=0;i<6;i++){
 const g=snapshots[i].comps[0].roundGroups.find(g=>g.id==='team-'+i);
 g.submitted=true;g.submittedAt=new Date().toISOString();
}
await Promise.all(coordinators.map((c,i)=>c.enqueue(snapshots[i])));
const reopened=await Promise.all(fixtures.map(login));
const remotes=await Promise.all(reopened.map(c=>createRecordStore(c).load('comps',compId)));
for(const remote of remotes)for(let i=0;i<6;i++){
 const g=remote.roundGroups.find(g=>g.id==='team-'+i);
 assert.equal(g.submitted,true);
 assert.equal(g.teamGross.length,18);
 assert.deepEqual(g.teamGross,Array.from({length:18},(_,hole)=>3+(hole+i)%4));
 assert.deepEqual(g.selectedDrivePlayerIds,Array.from({length:18},(_,hole)=>g.playerIds[hole%2]));
}
console.log('108 hole scores, 108 selected drives, 6 submissions confirmed by 6 fresh authenticated sessions', Date.now()-start,'ms');
await Promise.all([...sessions,...reopened].map(c=>c.auth.signOut({scope:'local'})));
