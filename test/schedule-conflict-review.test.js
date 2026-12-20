import test from 'node:test';
import assert from 'node:assert/strict';
import {createRecordSaveCoordinator} from '../src/recordSaveCoordinator.js';
const marker={kind:'comps',id:'event',conflicts:['roundSchedule']};
const baseline={comps:[{id:'event',name:'Cloud name'}],cards:[{id:'unrelated',gross:[4]}],syncBlockedRecords:[marker,{kind:'cards',id:'unrelated',conflicts:['gross[0]']}]};
test('reviewing one cloud record preserves unrelated conflicts and scores',async()=>{
 const remote={id:'event',name:'Cloud name'};
 const coordinator=createRecordSaveCoordinator({load:async()=>remote});coordinator.initialize(baseline);
 const local=structuredClone(baseline);local.comps[0].name='Local name';
 const next=await coordinator.acceptReviewedCloudRecord(local,'comps','event',remote);
 assert.equal(next.comps[0].name,'Cloud name');assert.deepEqual(next.cards,baseline.cards);assert.equal(next.syncBlockedRecords.length,1);assert.equal(next.syncBlockedRecords[0].kind,'cards');assert.equal(local.comps[0].name,'Local name');
});
test('review cannot accept a cloud record that changed since it was shown',async()=>{
 const coordinator=createRecordSaveCoordinator({load:async()=>({id:'event',name:'Changed again'})});coordinator.initialize(baseline);
 await assert.rejects(coordinator.acceptReviewedCloudRecord(baseline,'comps','event',baseline.comps[0]),/changed/);
 assert.deepEqual(coordinator.getBaseline(),baseline);
});
test('review leaves newer form edits untouched when its snapshot is stale',async()=>{
 const coordinator=createRecordSaveCoordinator({load:async()=>baseline.comps[0]});coordinator.initialize(baseline);
 await assert.rejects(coordinator.acceptReviewedCloudRecord(baseline,'comps','event',baseline.comps[0],{canCommit:()=>false}),/still saving/);
 assert.deepEqual(coordinator.getBaseline(),baseline);
});
