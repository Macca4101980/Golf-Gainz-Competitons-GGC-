import test from 'node:test';
import assert from 'node:assert/strict';
import {cleanStatsPatch,createHoleStatsStore,statsRoundKey} from '../src/holeStats.js';
const memory=()=>{const items=new Map();return {getItem:k=>items.get(k),setItem:(k,v)=>items.set(k,v)};};
const context={userId:'user-a',playerId:'player-a',competitionId:'competition',roundKey:'round-1'};
test('stats default off and do not send empty or invalid patches',async()=>{
 let calls=0;const store=createHoleStatsStore({...context,client:{rpc:()=>{calls++;}},storage:memory()});
 assert.equal(store.snapshot().values[0]?.tracking,undefined);
 store.patch(1,{gross:4,playerId:'other',putts:-1,firstPuttFeet:301});await store.flush();assert.equal(calls,0);
 assert.deepEqual(cleanStatsPatch({gir:false,putts:0,penalties:null,note:'a'.repeat(600)},1),{gir:false,putts:0,penalties:null,note:'a'.repeat(500)});
});
test('failed stats save survives reopening and is separate for each signed-in user',async()=>{
 const storage=memory();let offline=true;
 const client={rpc:async(_name,args)=>offline?{error:Error('offline')}:{data:args.p_patch}};
 const first=createHoleStatsStore({...context,client,storage});first.patch(0,{tracking:true});first.patch(1,{teeClub:'Driver',firstPuttFeet:32});
 await assert.rejects(first.flush());assert.match(first.snapshot().error,/not synced/);
 const other=createHoleStatsStore({...context,userId:'user-b',client,storage});assert.deepEqual(other.snapshot().values,{});
 const reopened=createHoleStatsStore({...context,client,storage});assert.equal(reopened.snapshot().values[1].firstPuttFeet,32);
 offline=false;await reopened.flush();assert.deepEqual(reopened.snapshot().pending,{});
});
test('a slow save preserves edits made while that save is in flight',async()=>{
 let finish;let started;const ready=new Promise(r=>started=r);let n=0;
 const client={rpc:async(_name,args)=>{if(n++===0){started();return new Promise(r=>finish=()=>r({data:args.p_patch}));}return {data:args.p_patch};}};
 const store=createHoleStatsStore({...context,client,storage:memory()});store.patch(1,{putts:2});const saving=store.flush();await ready;store.patch(1,{putts:3,penalties:1});finish();await saving;
 assert.equal(store.snapshot().values[1].putts,3);assert.equal(store.snapshot().pending[1].putts,3);await store.flush();assert.equal(store.snapshot().values[1].penalties,1);
});
test('Eclectic days and legacy rounds do not overwrite one another',()=>{
 const schedule=[{id:'day-one',starts:'2026-12-21T06:00:00Z',ends:'2026-12-21T18:00:00Z'},{id:'day-two',starts:'2026-12-22T06:00:00Z',ends:'2026-12-22T18:00:00Z'}];
 assert.equal(statsRoundKey({format:'stableford'}),'round-1');
 assert.notEqual(statsRoundKey({format:'eclectic'},{}),statsRoundKey({format:'eclectic'},{eclecticRounds:[{round:1,gross:Array(18).fill(4)}]}));
 assert.equal(statsRoundKey({format:'eclectic',roundSchedule:schedule},{},Date.parse('2026-12-21T12:00:00Z')),'day-one');
 assert.equal(statsRoundKey({format:'eclectic',roundSchedule:schedule},{},Date.parse('2026-12-22T12:00:00Z')),'day-two');
});
test('a thrown network failure keeps stats queued and reports the failed save',async()=>{
 const store=createHoleStatsStore({...context,storage:memory(),client:{rpc:async()=>{throw Error('network disconnected');}}});
 store.patch(1,{putts:1});await assert.rejects(store.flush());assert.match(store.snapshot().error,/not synced/);assert.deepEqual(store.snapshot().pending[1],{putts:1});
});
