import test from 'node:test';
import assert from 'node:assert/strict';
import {roundGroupSavePlan} from '../src/roundGroupSave.js';
import {createRecordSaveCoordinator} from '../src/recordSaveCoordinator.js';
import {createRecordStore} from '../src/recordStore.js';
import {FORMAT_RULES} from '../src/scoring.js';
import {GROUP_FORMAT_RULES} from '../src/groupScoring.js';

const formats=[...new Set([...Object.keys(FORMAT_RULES),...Object.keys(GROUP_FORMAT_RULES)])];
const initial=format=>({comps:[{id:'competition',format,entries:['a','b','c','d'],roundGroups:[
 {id:'one',playerIds:['a','b'],teamGross:['',''],selectedDrivePlayerIds:['','']},
 {id:'two',playerIds:['c','d'],teamGross:['',''],selectedDrivePlayerIds:['','']}
]}],cards:[],audit:[]});
for(const format of formats)test(format+' simultaneous group saves send only the edited card',async()=>{
 const base=initial(format),remote=structuredClone(base),calls=[];
 const store=()=>({hasBaseline:()=>true,saveFields:async()=>assert.fail('full competition save'),saveRoundGroup:async plan=>{
  calls.push(structuredClone(plan));
  await Promise.resolve();
  const groups=remote.comps[0].roundGroups,index=groups.findIndex(g=>g.id===plan.p_group_id);
  assert.deepEqual(groups[index],plan.p_expected_group);
  groups[index]=plan.p_next_group;
  return true;
 }});
 const clients=[0,1].map(()=>createRecordSaveCoordinator(store()));
 clients.forEach(c=>c.initialize(base));
 const a=structuredClone(base),b=structuredClone(base);
 a.comps[0].roundGroups[0].teamGross[0]=4;
 a.comps[0].roundGroups[0].selectedDrivePlayerIds[0]='a';
 b.comps[0].roundGroups[1].teamGross[0]=5;
 b.comps[0].roundGroups[1].selectedDrivePlayerIds[0]='d';
 await Promise.all([clients[0].enqueue(a),clients[1].enqueue(b)]);
 assert.deepEqual(calls.map(c=>c.p_group_id).sort(),['one','two']);
 assert.deepEqual(remote.comps[0].roundGroups,[a.comps[0].roundGroups[0],b.comps[0].roundGroups[1]]);
 a.comps[0].roundGroups[0].submitted=true;
 await clients[0].enqueue(a);
 assert.equal(remote.comps[0].roundGroups[0].submitted,true);
 assert.equal(remote.comps[0].roundGroups[1].teamGross[0],5);
});
test('round start uses a group addition, entries and invitation delta; never serializes another group',()=>{
 const base=initial('stableford').comps[0],next=structuredClone(base);
 next.roundGroups.push({id:'three',playerIds:['e','f']});next.entries.push('e','f');
 const plan=roundGroupSavePlan(base,next);
 assert.deepEqual(plan.p_entries_added,['e','f']);
 assert.equal(plan.p_expected_group,null);
 assert.deepEqual(plan.p_next_group,next.roundGroups[2]);
 assert.ok(!JSON.stringify(plan).includes('teamGross'));
});
test('management settings and removing or changing multiple teams require original versioned save',()=>{
 const base=initial('scramble').comps[0];
 assert.equal(roundGroupSavePlan(base,{...base,format:'florida'}),null);
 assert.equal(roundGroupSavePlan(base,{...base,roundGroups:[]}),null);
 assert.equal(roundGroupSavePlan(base,{...base,roundGroups:base.roundGroups.map(g=>({...g,submitted:true}))}),null);
});
test('record store calls narrow group RPC and does not wrongly accept a newer competition version',async()=>{
 let call;
 const store=createRecordStore({rpc:async(name,args)=>{call={name,args};return{data:true,error:null}}});
 store.seedVersions([{kind:'comps',id:'competition',version:3}]);
 const base=initial('scramble').comps[0],next=structuredClone(base);
 next.roundGroups[0].teamGross[0]=4;
 const plan=roundGroupSavePlan(base,next);
 await store.saveRoundGroup(plan);
 assert.deepEqual(call,{name:'ggc_save_round_group',args:plan});
 assert.equal(store.getVersion('comps','competition'),3);
});
