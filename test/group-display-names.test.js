import test from 'node:test';
import assert from 'node:assert/strict';
import {groupMemberLine} from '../src/groupDisplayNames.js';
import {planRecordChanges} from '../src/recordChanges.js';
import {readFileSync} from 'node:fs';
test('named three and four balls show every golfer without modifying the records',()=>{
 const state={players:['Dan','Andy','Fatty','Rhys'].map((name,i)=>({id:String(i),name})),comps:[],cards:[]};
 const before=structuredClone(state);
 assert.equal(groupMemberLine({name:'Group 1',playerIds:['0','1','2']},state),'Dan · Andy · Fatty');
 assert.equal(groupMemberLine({name:'Group 2',playerIds:['0','1','2','3']},state),'Dan · Andy · Fatty · Rhys');
 assert.equal(groupMemberLine({name:'Dan + Andy',playerIds:['0','1']},state),'');
 assert.deepEqual(state,before);assert.deepEqual(planRecordChanges(before,state),[]);
 for(const [path,projection] of [['../src/main.jsx','displayState'],['../src/GroupScoreScreen.jsx','leaderboardView.state']]){
  const source=readFileSync(new URL(path,import.meta.url),'utf8');
  assert.ok(source.includes('groupMemberLine(r,'+projection+')'));
 }
});
