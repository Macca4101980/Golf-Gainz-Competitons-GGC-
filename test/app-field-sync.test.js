import test from 'node:test';
import assert from 'node:assert/strict';
import {toRecordSnapshot,mergeRecordSnapshotIntoAppState} from '../src/recordModel.js';
import {createRecordSaveCoordinator} from '../src/recordSaveCoordinator.js';
import {planRecordChanges,RECORD_COLLECTIONS} from '../src/recordChanges.js';
import {createRecordStore} from '../src/recordStore.js';

function mockStore(initial){
 const records=new Map(),versions=new Map(),writes=[];let rejectNext=false;
 for(const [kind,items] of Object.entries(initial))for(const item of items||[]){records.set(kind+':'+item.id,structuredClone(item));versions.set(kind+':'+item.id,1)}
 return {
  writes,
  setRemote(kind,id,data,version){records.set(kind+':'+id,structuredClone(data));versions.set(kind+':'+id,version)},
  hasBaseline:(kind,id)=>versions.has(kind+':'+id),
  async load(kind,id){const key=kind+':'+id;return structuredClone(records.get(key)||null)},
  async loadAll(kinds){return Object.fromEntries(kinds.map(kind=>[kind,[...records.entries()].filter(([key])=>key.startsWith(kind+':')).map(([,value])=>structuredClone(value))]))},
  rejectNextSave(){rejectNext=true},
  async save(kind,id,data,{deleted=false}={}){const key=kind+':'+id;writes.push({kind,id,data:structuredClone(data),deleted,fields:null});if(rejectNext){rejectNext=false;throw Error('GGC_VERSION_CONFLICT')}const version=(versions.get(key)||0)+1;versions.set(key,version);if(deleted)records.delete(key);else records.set(key,structuredClone(data));return version},
  async saveFields(kind,id,data,fields,{deleted=false}={}){const key=kind+':'+id,patch=Object.fromEntries(fields.map(field=>[field,structuredClone(data[field])]));writes.push({kind,id,data:patch,deleted,fields:[...fields]});if(rejectNext){rejectNext=false;throw Error('GGC_VERSION_CONFLICT')}const version=(versions.get(key)||0)+1;versions.set(key,version);if(deleted)records.delete(key);else records.set(key,{...records.get(key),...patch});return version},
 };
}

test('all persistent collections are on the record-level path',()=>{
 for(const kind of ['players','societies','comps','cards','leagues','courses','audit','societyInvites','appFields'])assert.ok(RECORD_COLLECTIONS.includes(kind));
 const changes=planRecordChanges({players:[{id:'p1',name:'A',hi:4}],cards:[{id:'c1',gross:[4]}]},{players:[{id:'p1',name:'A',hi:5}],cards:[{id:'c1',gross:[4]}]});
 assert.deepEqual(changes.map(({kind,id})=>({kind,id})),[{kind:'players',id:'p1'}]);
});

test('an offline duplicate cannot replace a recovered historical card or block the current card',async()=>{
 const paper={id:'paper-recovery',compId:'week6',playerId:'me',gross:[4,5],submitted:true};
 const initial={players:[],societies:[],comps:[],cards:[paper],leagues:[],courses:[],audit:[],societyInvites:[],appFields:[]};
 const store=mockStore(initial),coordinator=createRecordSaveCoordinator(store);coordinator.initialize(initial);
 const local=structuredClone(initial);local.cards.push({id:'old-offline',compId:'week6',playerId:'me',gross:[8,9]},{id:'current',compId:'week7',playerId:'me',gross:[3,4]});
 await assert.rejects(coordinator.enqueue(local),/another scorecard/);
 assert.deepEqual(await store.load('cards','paper-recovery'),paper);
 assert.equal(await store.load('cards','old-offline'),null);
 assert.deepEqual((await store.load('cards','current')).gross,[3,4]);
 const recovered=await coordinator.recoverVersionConflict(local,{isolateConflicts:true});
 assert.match(recovered.conflicts.join(' '),/another scorecard/);
 assert.deepEqual(recovered.snapshot.cards.find(card=>card.id==='old-offline').gross,[8,9]);
 await assert.rejects(coordinator.enqueue(recovered.snapshot),/another scorecard/);
 assert.deepEqual(await store.load('cards','paper-recovery'),paper);
});

test('isolated recovery never overwrites a contested hole while saving another golfer',async()=>{
 const initial={players:[],societies:[],comps:[],cards:[{id:'mine',compId:'week',playerId:'me',gross:[4]}],leagues:[],courses:[],audit:[],societyInvites:[],appFields:[]};
 const store=mockStore(initial),coordinator=createRecordSaveCoordinator(store);coordinator.initialize(initial);
 const local=structuredClone(initial);local.cards[0].gross=[3];local.cards.push({id:'partner',compId:'week',playerId:'partner',gross:[5]});
 store.rejectNextSave();await assert.rejects(coordinator.enqueue(local),/GGC_VERSION_CONFLICT/);
 store.setRemote('cards','mine',{...initial.cards[0],gross:[6]},2);
 const recovered=await coordinator.recoverVersionConflict(local,{isolateConflicts:true});
 assert.equal(recovered.conflictDetails[0].hole,0);
 await assert.rejects(coordinator.enqueue(recovered.snapshot),/GGC_VERSION_CONFLICT/);
 assert.deepEqual((await store.load('cards','mine')).gross,[6]);
 assert.deepEqual((await store.load('cards','partner')).gross,[5]);
 assert.deepEqual(coordinator.getDesired().cards.find(card=>card.id==='mine').gross,[3]);
 // Retain the held copy through a full app restart, then run recovery again.
 // A new cloud baseline cannot authorize the previously contested local 3.
 const reopenedInitial={...initial,cards:[{...initial.cards[0],gross:[6]},local.cards[1]],syncBlockedRecords:recovered.snapshot.syncBlockedRecords};
 const reopenedStore=mockStore(reopenedInitial),reopened=createRecordSaveCoordinator(reopenedStore);reopened.initialize(reopenedInitial);
 await assert.rejects(reopened.enqueue(recovered.snapshot),/GGC_VERSION_CONFLICT/);
 const again=await reopened.recoverVersionConflict(recovered.snapshot,{isolateConflicts:true});
 assert.ok(again.conflicts.length);
 await assert.rejects(reopened.enqueue(again.snapshot),/GGC_VERSION_CONFLICT/);
 assert.deepEqual((await reopenedStore.load('cards','mine')).gross,[6]);
 assert.deepEqual(again.snapshot.cards.find(card=>card.id==='mine').gross,[3]);
});

test('recovery acknowledges an identical new record returned with JSONB key order',async()=>{
 const initial={players:[],societies:[],comps:[],cards:[],leagues:[],courses:[],audit:[],societyInvites:[],appFields:[]};
 const store=mockStore(initial),coordinator=createRecordSaveCoordinator(store);coordinator.initialize(initial);
 const local=structuredClone(initial);local.appFields=[{id:'setting',scope:'user',userId:'me',field:'setting',subjectId:'theme',value:{foreground:'white',background:'black'}}];
 store.rejectNextSave();await assert.rejects(coordinator.enqueue(local),/GGC_VERSION_CONFLICT/);
 store.setRemote('appFields','setting',{value:{background:'black',foreground:'white'},subjectId:'theme',field:'setting',userId:'me',scope:'user',id:'setting'},2);
 const recovered=await coordinator.recoverVersionConflict(local);
 assert.deepEqual(recovered.conflicts,[]);
 await coordinator.enqueue(recovered.snapshot);
 assert.equal(store.writes.length,1);
});

test('an old playing-group recovery conflict retains the old edit while saving the current cards',async()=>{
 const initial={players:[],societies:[],comps:[{id:'old',entries:['me'],roundGroups:[{id:'old-group',playerIds:['me']}]},{id:'current',entries:['me'],roundGroups:[]}],cards:[],leagues:[],courses:[],audit:[],societyInvites:[],appFields:[]};
 const store=mockStore(initial),coordinator=createRecordSaveCoordinator(store);coordinator.initialize(initial);
 const local=structuredClone(initial);local.comps[0].roundGroups[0].startedAt='2026-10-17T09:00:00Z';local.comps[1].roundGroups=[{id:'now',playerIds:['me'],startedAt:'2026-12-09T09:00:00Z'}];local.cards=[{id:'new-card',compId:'current',playerId:'me',gross:[4,5]}];
 store.rejectNextSave();await assert.rejects(coordinator.enqueue(local),/GGC_VERSION_CONFLICT/);
 // An administrator removed an old group while the phone was offline.
 store.setRemote('comps','old',{id:'old',entries:['me'],roundGroups:[]},2);
 const recovered=await coordinator.recoverVersionConflict(local,{isolateConflicts:true});
 assert.ok(recovered.snapshot);
 assert.match(recovered.conflicts.join(' '),/roundGroups deletion/);
 await assert.rejects(coordinator.enqueue(recovered.snapshot),/GGC_VERSION_CONFLICT/);
 assert.deepEqual((await store.load('cards','new-card')).gross,[4,5]);
 assert.deepEqual((await store.load('comps','old')).roundGroups,[]);
 assert.deepEqual(coordinator.getDesired().comps[0],local.comps[0]);
 assert.deepEqual(planRecordChanges(coordinator.getBaseline(),recovered.snapshot).map(x=>x.id),['old']);
});

test('a denied old competition does not block another round or its cards, and remains pending',async()=>{
 const initial={players:[],societies:[],comps:[{id:'week1',roundGroups:[]},{id:'week7',roundGroups:[]}],cards:[],leagues:[],courses:[],audit:[],societyInvites:[],appFields:[]};
 const store=mockStore(initial),saveFields=store.saveFields;
 store.saveFields=async(kind,id,...args)=>{if(kind==='comps'&&id==='week1')throw Error('GGC_ACCESS_DENIED');return saveFields(kind,id,...args)};
 const coordinator=createRecordSaveCoordinator(store);coordinator.initialize(initial);
 const local=structuredClone(initial);
 local.comps[0].roundGroups=[{id:'old-retained',playerIds:['me','partner']}];
 local.comps[1].roundGroups=[{id:'current',playerIds:['me','partner']}];
 local.cards=[{id:'my-card',compId:'week7',playerId:'me',gross:[4,5]},{id:'partner-card',compId:'week7',playerId:'partner',gross:[5,4]}];
 await assert.rejects(coordinator.enqueue(local),error=>{
  assert.match(error.message,/GGC_ACCESS_DENIED/);
  assert.equal(error.savedCount,3);
  assert.deepEqual(error.failedRecords,[{kind:'comps',id:'week1'}]);
  return true;
 });
 assert.deepEqual((await store.load('comps','week1')).roundGroups,[]);
 assert.deepEqual((await store.load('comps','week7')).roundGroups,local.comps[1].roundGroups);
 assert.deepEqual((await store.load('cards','partner-card')).gross,[5,4]);
 assert.deepEqual(planRecordChanges(coordinator.getBaseline(),local).map(({kind,id})=>({kind,id})),[{kind:'comps',id:'week1'}]);
 assert.deepEqual(coordinator.getFailedDesired(),local);
 // A later hole edit must also upload despite the retained rejection.
 local.cards[0].gross[1]=3;
 await assert.rejects(coordinator.enqueue(local),/GGC_ACCESS_DENIED/);
 assert.deepEqual((await store.load('cards','my-card')).gross,[4,3]);
});

test('a failed current competition does not bypass permission checks on its partner card',async()=>{
 const initial={players:[],societies:[],comps:[{id:'week',roundGroups:[]}],cards:[],leagues:[],courses:[],audit:[],societyInvites:[],appFields:[]};
 const store=mockStore(initial),save=store.save;
 store.saveFields=async()=>{throw Error('GGC_ACCESS_DENIED')};
 store.save=async(kind,id,...args)=>{if(kind==='cards')throw Error('GGC_ACCESS_DENIED');return save(kind,id,...args)};
 const coordinator=createRecordSaveCoordinator(store);coordinator.initialize(initial);
 const local=structuredClone(initial);local.comps[0].roundGroups=[{id:'mine',playerIds:['me','outsider']}];local.cards=[{id:'forbidden',compId:'week',playerId:'outsider',gross:[2]}];
 await assert.rejects(coordinator.enqueue(local),/GGC_ACCESS_DENIED/);
 assert.equal(await store.load('cards','forbidden'),null);
 assert.deepEqual(coordinator.getBaseline(),initial);
 assert.deepEqual(coordinator.getFailedDesired(),local);
});

test('recovering a denied round leaves unrelated playing groups byte-for-byte unchanged',async()=>{
 const other={id:'other',playerIds:['other-player'],startedAt:'2026-12-01T09:00:00Z',startedBy:'other-player'};
 const initial={players:[],societies:[],comps:[{id:'week',entries:['me','other-player'],roundGroups:[other]}],cards:[],leagues:[],courses:[],audit:[],societyInvites:[],appFields:[]};
 const store=mockStore(initial),saveFields=store.saveFields;
 let denied=true;
 store.saveFields=async(...args)=>{if(denied)throw Error('GGC_ACCESS_DENIED');return saveFields(...args)};
 const coordinator=createRecordSaveCoordinator(store);coordinator.initialize(initial);
 const local=structuredClone(initial);local.comps[0].roundGroups.push({id:'mine',playerIds:['me'],startedAt:'2026-12-09T09:00:00Z',startedBy:'me'});
 await assert.rejects(coordinator.enqueue(local),/GGC_ACCESS_DENIED/);
 const recovered=await coordinator.recoverVersionConflict(local);
 assert.deepEqual(recovered.conflicts,[]);
 assert.deepEqual(recovered.snapshot.comps[0].roundGroups.find(g=>g.id==='other'),other);
 denied=false;
 await coordinator.enqueue(recovered.snapshot);
 assert.deepEqual((await store.load('comps','week')).roundGroups[0],other);
});

test('one changed control sends only that field to the record patch RPC',async()=>{
 const initial={players:[{id:'p1',name:'A',hi:4}],societies:[],comps:[],cards:[],leagues:[],courses:[],audit:[],societyInvites:[],appFields:[]};
 const store=mockStore(initial),coordinator=createRecordSaveCoordinator(store);coordinator.initialize(initial);
 const changed=structuredClone(initial);changed.players[0].hi=5;
 await coordinator.enqueue(changed);
 assert.deepEqual(store.writes[0].fields,['hi']);
 assert.deepEqual(store.writes[0].data,{hi:5});
});

test('record store sends only the changed field with the expected version',async()=>{
 let call;
 const store=createRecordStore({rpc:async(name,args)=>{call={name,args};return {data:8,error:null}}});
 store.seedVersions([{kind:'players',id:'p1',version:7}]);
 await store.saveFields('players','p1',{id:'p1',name:'A',hi:5},['hi']);
 assert.equal(call.name,'ggc_patch_record');
 assert.deepEqual(call.args,{p_kind:'players',p_id:'p1',p_patch:{hi:5},p_fields:['hi'],p_expected_version:7,p_deleted:false});
});

test('root controls become independent field records and round-trip without an app snapshot write',()=>{
 const state={players:[{id:'p1',name:'A'}],societies:[{id:'s1'}],oom:{s1:{bestCount:8,mode:'position'}},settings:{adminPin:'1234',theme:'dark'},contacts:{p1:['p2']},hiddenContacts:{p1:['p3']},currentSocietyId:'s1'};
 const records=toRecordSnapshot(state,{userId:'u1',mayAdministerSociety:()=>true});
 assert.equal(records.appFields.find(x=>x.field==='setting'&&x.subjectId==='adminPin').value,'1234');
 assert.equal(records.appFields.find(x=>x.field==='oom'&&x.subjectId==='bestCount').value,8);
 const changed=structuredClone(state);changed.settings.theme='light';
 const after=toRecordSnapshot(changed,{userId:'u1',mayAdministerSociety:()=>true});
 const changes=planRecordChanges(records,after);
 assert.deepEqual(changes.map(x=>x.id),['user:u1:setting:theme']);
 const roundTrip=mergeRecordSnapshotIntoAppState(state,records,{userId:'u1'});
 assert.equal(roundTrip.settings.adminPin,'1234');
 assert.equal(roundTrip.oom.s1.bestCount,8);
 assert.deepEqual(roundTrip.contacts.p1,['p2']);
});

test('a retained placeholder scorecard is persisted against its explicit claimed identity',()=>{
 const state={
  players:[
   {id:'wl-heir-shmidt',name:'Heir Shmidt',mergedInto:'claimed-heir'},
   {id:'claimed-heir',name:'Heir Shmidt',authUserId:'claimed-heir'},
  ],
  societies:[],comps:[],leagues:[],courses:[],audit:[],societyInvites:[],
  cards:[{id:'heir-card',playerId:'wl-heir-shmidt',compId:'week',gross:[4]}],
 };
 const records=toRecordSnapshot(state,{userId:'hooky'});
 assert.equal(records.cards[0].playerId,'claimed-heir');
 assert.equal(state.cards[0].playerId,'wl-heir-shmidt');
});

test('a remote edit to another field is merged and the pending local field is saved alone',async()=>{
 const initial={players:[{id:'p1',name:'Old',hi:4}],societies:[],comps:[],cards:[],leagues:[],courses:[],audit:[],societyInvites:[],appFields:[]};
 const store=mockStore(initial),coordinator=createRecordSaveCoordinator(store);coordinator.initialize(initial);
 const local=structuredClone(initial);local.players[0].name='Local name';store.rejectNextSave();
 await assert.rejects(coordinator.enqueue(local),/GGC_VERSION_CONFLICT/);
 const remote={id:'p1',name:'Old',hi:5};store.setRemote('players','p1',remote,2);
 const result=await coordinator.recoverVersionConflict(local);
 assert.deepEqual(result.conflicts,[]);
 const merged=result.snapshot;
 assert.equal(merged.players[0].name,'Local name');
 assert.equal(merged.players[0].hi,5);
 await coordinator.enqueue(merged);
 assert.equal(store.writes.length,2);
 assert.deepEqual(store.writes[1].fields,['name']);
 assert.deepEqual(store.writes[1].data,{name:'Local name'});
 assert.deepEqual(await store.load('players','p1'),{id:'p1',name:'Local name',hi:5});
});

test('an access-denied stale snapshot is safely rebased before retry',async()=>{
 const initial={players:[],societies:[],comps:[{id:'week',entries:['me'],roundGroups:[{id:'mine',playerIds:['me'],teamGross:[4]},{id:'other',playerIds:['other'],teamGross:[5]}]}],cards:[],leagues:[],courses:[],audit:[],societyInvites:[],appFields:[]};
 const store=mockStore(initial),coordinator=createRecordSaveCoordinator(store);coordinator.initialize(initial);
 const local=structuredClone(initial);local.comps[0].roundGroups[0].teamGross=[3];
 store.rejectNextSave();
 await assert.rejects(coordinator.enqueue(local),/GGC_VERSION_CONFLICT/);
 // Model the same stale non-caller group that the database transition guard
 // reports as access denied after an offline session.
 coordinator.getLastFailure().message=coordinator.getLastFailure().message.replace('GGC_VERSION_CONFLICT','GGC_ACCESS_DENIED');
 store.setRemote('comps','week',{...initial.comps[0],roundGroups:[initial.comps[0].roundGroups[0],{...initial.comps[0].roundGroups[1],teamGross:[6]}]},2);
 const result=await coordinator.recoverVersionConflict(local);
 assert.deepEqual(result.conflicts,[]);
 assert.deepEqual(result.snapshot.comps[0].roundGroups.find(g=>g.id==='mine').teamGross,[3]);
 assert.deepEqual(result.snapshot.comps[0].roundGroups.find(g=>g.id==='other').teamGross,[6]);
 await coordinator.enqueue(result.snapshot);
 assert.deepEqual((await store.load('comps','week')).roundGroups.find(g=>g.id==='mine').teamGross,[3]);
});

test('same-field edits are surfaced as conflicts without replacing either value',async()=>{
 const initial={players:[{id:'p1',name:'Old',hi:4}],societies:[],comps:[],cards:[],leagues:[],courses:[],audit:[],societyInvites:[],appFields:[]};
 const store=mockStore(initial),coordinator=createRecordSaveCoordinator(store);coordinator.initialize(initial);
 const local=structuredClone(initial);local.players[0].name='Local name';store.rejectNextSave();
 await assert.rejects(coordinator.enqueue(local),/GGC_VERSION_CONFLICT/);
 store.setRemote('players','p1',{id:'p1',name:'Remote name',hi:4},3);
 const result=await coordinator.recoverVersionConflict(local);
 assert.deepEqual(result.conflicts,['players/p1/name']);
 assert.equal(coordinator.getDesired().players[0].name,'Local name');
 assert.equal((await store.load('players','p1')).name,'Remote name');
});

function readClient(initial,tombstones={}){
 const api={reads:0,writes:0,fail:false,
  from(){let kind;return {select(){return this},eq(_key,value){kind=value;return this},order(){return this},async range(){api.reads++;if(api.fail)return {data:null,error:Error('offline')};return {data:[...(initial[kind]||[]).map(data=>({record_id:data.id,data,version:3,deleted:false})),...(tombstones[kind]||[]).map(id=>({record_id:id,data:{id},version:4,deleted:true}))],error:null}}}},
  async rpc(){api.writes++;throw Error('Startup must not write any records')}
 };return api;
}

const {createAppRecordSession}=await import('../src/appRecordSync.js');

test('startup retains a held local score even when the cloud card is newer',async()=>{
 const cloud={id:'held',compId:'week',playerId:'me',gross:[6],updatedAt:'2026-12-09T12:00:00Z'};
 const local={...cloud,gross:[3],updatedAt:'2026-12-08T12:00:00Z'};
 const markers=[{kind:'cards',id:'held',conflicts:['held/gross[0]']}];
 const client=readClient({cards:[cloud],appFields:[{id:'user:me:currentSocietyId',scope:'user',userId:'me',field:'currentSocietyId',value:'default-society'}]}),session=createAppRecordSession(client);
 const loaded=await session.load({cards:[local],syncBlockedRecords:markers},{userId:'me'});
 assert.deepEqual(loaded.snapshot.cards[0].gross,[3]);
 const snapshot=toRecordSnapshot(loaded.snapshot,{userId:'me'});
 assert.deepEqual(snapshot.syncBlockedRecords,markers);
 await assert.rejects(session.coordinator.enqueue(snapshot),/GGC_VERSION_CONFLICT/);
 assert.equal(client.writes,0);
 assert.deepEqual(mergeRecordSnapshotIntoAppState(loaded.snapshot,{...snapshot,syncBlockedRecords:[]},{userId:'me'}).syncBlockedRecords,[]);
});

test('record startup reads real groups without importing hidden default IDs or stale settings',async()=>{
 const client=readClient({societies:[{id:'real-group',name:'Winter League'}],appFields:[{id:'user:u1:setting:theme',scope:'user',userId:'u1',field:'setting',subjectId:'theme',value:'dark'}]});
 const session=createAppRecordSession(client);
 const local={societies:[{id:'default-society'}],courses:[{id:'harlestone'}],settings:{adminPin:'stale'},contacts:{other:['private']},oom:{other:{bestCount:5}},deletedSocietyIds:['real-group']};
 const before=structuredClone(local);
 const result=await session.load(local,{userId:'u1'});
 assert.deepEqual(result.snapshot.societies,[{id:'real-group',name:'Winter League'}]);
 assert.deepEqual(result.snapshot.courses,[]);
 assert.deepEqual(result.snapshot.settings,{theme:'dark'});
 assert.deepEqual(result.snapshot.contacts,{});
 assert.deepEqual(result.snapshot.oom,{});
 assert.deepEqual(result.snapshot.deletedSocietyIds,[]);
 assert.deepEqual(local,before);
 assert.equal(client.writes,0);
 assert.equal(session.store.getVersion('societies','real-group'),3);
 assert.equal(session.coordinator.isInitialized(),true);
 await result.finishHydration;
 assert.equal(session.coordinator.isInitialized(),true);
});

test('large audit history does not block operational startup',async()=>{
 let auditReads=0;
 const client={
  from(){let kind;return {select(){return this},eq(_key,value){kind=value;return this},order(){return this},async range(){
   if(kind==='audit')auditReads++;
   const data=kind==='players'?[{record_id:'p1',data:{id:'p1',name:'Ready'},version:1,deleted:false}]:[];
   return {data,error:null};
  }}}
 };
 const session=createAppRecordSession(client);
 const started=await session.load({}, {userId:'u1'});
 assert.equal(started.snapshot.players[0].name,'Ready');
 assert.equal(session.coordinator.isInitialized(),true);
 assert.equal(auditReads,0);
 await started.finishHydration;
 assert.equal(session.coordinator.isInitialized(),true);
});

test('startup retains newer local cards and only the locally newer shared round group',async()=>{
 const remoteComp={id:'week',name:'Week',roundGroups:[
  {id:'mine',updatedAt:'2026-11-24T12:00:00Z',teamGross:[4]},
  {id:'other',updatedAt:'2026-11-24T12:30:00Z',teamGross:[5]}
 ]};
 const client=readClient({
  cards:[{id:'summy-card',updatedAt:'2026-11-24T12:00:00Z',gross:[4]}],
  comps:[remoteComp]
 });
 const local={
  cards:[{id:'summy-card',updatedAt:'2026-11-24T12:55:00Z',gross:[3]}],
  comps:[{...remoteComp,roundGroups:[
   {id:'mine',updatedAt:'2026-11-24T12:55:00Z',teamGross:[3]},
   {id:'other',updatedAt:'2026-11-24T12:10:00Z',teamGross:[6]}
  ]}]
 };
 const session=createAppRecordSession(client);
 const result=await session.load(local,{userId:'u1'});
 assert.deepEqual(result.snapshot.cards[0].gross,[3]);
 assert.deepEqual(result.snapshot.comps[0].roundGroups.find(group=>group.id==='mine').teamGross,[3]);
 assert.deepEqual(result.snapshot.comps[0].roundGroups.find(group=>group.id==='other').teamGross,[5]);
 assert.deepEqual(session.coordinator.getBaseline().cards[0].gross,[4]);
 assert.deepEqual(session.coordinator.getBaseline().comps[0].roundGroups.find(group=>group.id==='mine').teamGross,[4]);
});

test('startup discards an archived cached card while retaining genuinely unsaved offline scores',async()=>{
 const complete={id:'complete',compId:'week',playerId:'heir',updatedAt:'2026-11-29T14:12:47Z',gross:[4,3,6,5]};
 const partial={id:'partial',compId:'week',playerId:'heir',updatedAt:'2026-11-29T14:15:00Z',gross:[4,3,0,0]};
 const offline={id:'offline',compId:'other-week',playerId:'hooky',updatedAt:'2026-11-29T14:16:00Z',gross:[5]};
 const client=readClient({cards:[complete]},{cards:['partial']});
 const local={cards:[partial,complete,offline]};
 const session=createAppRecordSession(client);
 const result=await session.load(local,{userId:'u1'});
 assert.deepEqual(result.snapshot.cards,[complete,offline]);
 assert.deepEqual(session.coordinator.getBaseline().cards,[complete]);
 assert.equal(session.store.getVersion('cards','partial'),4);
 assert.equal(client.writes,0);
 assert.equal(local.cards[0],partial);
});

test('concurrent startup and token refresh share one load and preserve pending local changes',async()=>{
 const client=readClient({players:[{id:'p1',name:'Original'}]});
 const session=createAppRecordSession(client);
 const [a,b]=await Promise.all([session.load({}, {userId:'u1'}),session.load({}, {userId:'u1'})]);
 await a.finishHydration;
 assert.equal(client.reads,8);
 a.snapshot.players[0].name='Local edit';
 assert.equal(b.snapshot.players[0].name,'Original');
 const desired=structuredClone(session.coordinator.getBaseline());desired.players[0].name='Pending edit';
 await assert.rejects(session.coordinator.enqueue(desired),/Startup must not write/);
 await session.load({}, {userId:'u1'});
 assert.equal(client.reads,8);
 assert.equal(session.coordinator.getDesired().players[0].name,'Pending edit');
 const other=createAppRecordSession(readClient({players:[{id:'p2',name:'Other'}]}));
 await other.load({}, {userId:'u2'});
 assert.equal(other.store.getVersion('players','p1'),null);
 assert.equal(other.coordinator.getBaseline().players[0].id,'p2');
});

test('failed startup leaves coordinator uninitialized and permits a read-only retry',async()=>{
 const client=readClient({societies:[{id:'s1'}]});client.fail=true;
 const session=createAppRecordSession(client);
 await assert.rejects(session.load({societies:[{id:'local'}]}),/offline/);
 assert.equal(session.coordinator.isInitialized(),false);
 assert.equal(client.writes,0);
 client.fail=false;
 const result=await session.load({societies:[{id:'local'}]});
 assert.equal(result.snapshot.societies[0].id,'s1');
 assert.equal(session.coordinator.isInitialized(),true);
 assert.equal(client.writes,0);
});

test('cleared hole is saved and reloaded as blank without changing a partner card',async()=>{
 const initial={cards:[{id:'a',playerId:'p1',compId:'c',gross:[4,0,5]},{id:'b',playerId:'p2',compId:'c',gross:[3,4,5]}]};
 const store=mockStore(initial),coordinator=createRecordSaveCoordinator(store);
 coordinator.initialize(initial);
 const cleared=structuredClone(initial);cleared.cards[0].gross[0]='';
 await coordinator.enqueue(cleared);
 const reopened=await store.loadAll(['cards']);
 assert.deepEqual(reopened.cards.find(c=>c.id==='a').gross,['',0,5]);
 assert.deepEqual(reopened.cards.find(c=>c.id==='b').gross,[3,4,5]);
 assert.equal(store.writes.length,1);
 assert.equal(store.writes[0].id,'a');
});

test('a denied historical card cannot block a new submitted round, and is retained',async()=>{
 const {roundSubmissionAcknowledged}=await import('../src/roundSubmissionSave.js');
 const initial=toRecordSnapshot({comps:[{id:'new-comp'}]});
 const store=mockStore(initial),save=store.save;
 store.save=async(kind,id,...args)=>{if(kind==='cards'&&id==='old-card')throw Error('GGC_ACCESS_DENIED');return save(kind,id,...args)};
 const coordinator=createRecordSaveCoordinator(store);coordinator.initialize(initial);
 const local=structuredClone(initial);
 local.cards=[{id:'old-card',compId:'old-comp',playerId:'me',gross:[5]},{id:'new-card',compId:'new-comp',playerId:'me',gross:[4],submitted:true}];
 local.audit=[{id:'new-audit',compId:'new-comp'}];
 const scope={compId:'new-comp',cardIds:['new-card'],auditId:'new-audit'};
 assert.equal(roundSubmissionAcknowledged(coordinator,local,scope),false);
 await assert.rejects(coordinator.enqueue(local),error=>{
  assert.deepEqual(error.failedRecords,[{kind:'cards',id:'old-card'}]);
  assert.equal(error.savedCount,2);return true;
 });
 assert.equal(roundSubmissionAcknowledged(coordinator,local,scope),true);
 assert.equal(await store.load('cards','old-card'),null);
 assert.deepEqual(coordinator.getFailedDesired().cards[0],local.cards[0]);
 assert.deepEqual(await store.load('cards','new-card'),local.cards[1]);
 assert.equal(roundSubmissionAcknowledged(coordinator,local,{...scope,cardIds:['old-card']}),false);
 assert.equal(roundSubmissionAcknowledged(coordinator,local,{...scope,auditId:'missing'}),false);
 assert.equal(roundSubmissionAcknowledged(coordinator,local,{...scope,leagueId:'missing'}),false);
 local.cards[1].gross=[7];
 assert.equal(roundSubmissionAcknowledged(coordinator,local,scope),false);
});

test('identical automatic saves share an in-flight explicit round save without superseding it',async()=>{
 const {roundSubmissionAcknowledged,roundSubmissionPriority}=await import('../src/roundSubmissionSave.js');
 const initial=toRecordSnapshot({comps:[{id:'new-comp'}]});
 const store=mockStore(initial),save=store.save;
 let release;const gate=new Promise(resolve=>release=resolve);
 store.save=async(kind,id,...args)=>{if(id==='new-card')await gate;if(id==='old-card')throw Error('GGC_ACCESS_DENIED');return save(kind,id,...args)};
 const coordinator=createRecordSaveCoordinator(store);coordinator.initialize(initial);
 const local=structuredClone(initial);
 local.cards=[{id:'old-card',compId:'old-comp',playerId:'me'},{id:'new-card',compId:'new-comp',playerId:'me',gross:[4],submitted:true}];
 local.audit=[{id:'new-audit',compId:'new-comp'}];
 const scope={compId:'new-comp',cardIds:['new-card'],auditId:'new-audit'};
 const first=coordinator.enqueue(local,{priorityRecords:roundSubmissionPriority(scope)});
 await new Promise(resolve=>setImmediate(resolve));
 const second=coordinator.enqueue(local);
 assert.equal(first,second);
 release();
 await assert.rejects(first,/GGC_ACCESS_DENIED/);
 assert.deepEqual(store.writes.map(row=>row.id),['new-card','new-audit']);
 assert.equal(roundSubmissionAcknowledged(coordinator,local,scope),true);
});

test('priority round is confirmed before unrelated slow historical writes finish',async()=>{
 const {roundSubmissionAcknowledged,roundSubmissionPriority}=await import('../src/roundSubmissionSave.js');
 const initial=toRecordSnapshot({comps:[{id:'new-comp'}]});
 const store=mockStore(initial),save=store.save;
 let release;const gate=new Promise(resolve=>release=resolve);
 store.save=async(kind,id,...args)=>{if(id==='old-card'){await gate;throw Error('GGC_ACCESS_DENIED')}return save(kind,id,...args)};
 const coordinator=createRecordSaveCoordinator(store);coordinator.initialize(initial);
 const local=structuredClone(initial);
 local.cards=[{id:'old-card',compId:'old-comp',playerId:'me'},{id:'new-card',compId:'new-comp',playerId:'me',gross:[4],submitted:true}];
 local.audit=[{id:'new-audit',compId:'new-comp'}];
 const scope={compId:'new-comp',cardIds:['new-card'],auditId:'new-audit'};
 let confirmed;const acknowledgement=new Promise(resolve=>confirmed=resolve);
 const pending=coordinator.enqueue(local,{priorityRecords:roundSubmissionPriority(scope),onPrioritySaved:()=>confirmed(roundSubmissionAcknowledged(coordinator,local,scope))});
 assert.equal(await acknowledgement,true);
 release();await assert.rejects(pending,/GGC_ACCESS_DENIED/);
});

test('a course save can acknowledge its own record before an unrelated denied card',async()=>{
 const {courseChangesAcknowledged,courseSavePriority}=await import('../src/courseSave.js');
 const initial=toRecordSnapshot({});
 const store=mockStore(initial),save=store.save;
 let release;const gate=new Promise(resolve=>release=resolve);
 store.save=async(kind,id,...args)=>{if(id==='old-card'){await gate;throw Error('GGC_ACCESS_DENIED')}return save(kind,id,...args)};
 const coordinator=createRecordSaveCoordinator(store);coordinator.initialize(initial);
 const local=structuredClone(initial);
 local.cards=[{id:'old-card',compId:'old-comp',playerId:'me'}];
 local.courses=[{id:'qa-course',name:'Test course',tees:[]}];
 let confirmed;const acknowledgement=new Promise(resolve=>confirmed=resolve);
 const pending=coordinator.enqueue(local,{priorityRecords:courseSavePriority(coordinator,local),onPrioritySaved:()=>confirmed(courseChangesAcknowledged(coordinator,local))});
 assert.equal(await acknowledgement,true);
 release();await assert.rejects(pending,/GGC_ACCESS_DENIED/);
 assert.deepEqual(await store.load('courses','qa-course'),local.courses[0]);
});
