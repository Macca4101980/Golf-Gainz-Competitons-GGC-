import test from 'node:test';
import assert from 'node:assert/strict';
import {mergeDelta,recordKey,versionManifest,nextCheck} from '../supabase/functions/ggc-competition-progress/progression-cache.js';
const r=(kind,record_id,version,data={})=>({kind,record_id,version,data});
test('unchanged rows retained, changed row replaced, deletion removed, new row added',()=>{
 const original=[r('cards','a','1',{gross:[4]}),r('cards','b','1'),r('courses','x','7')];
 const cache=new Map(original.map(row=>[recordKey(row),row]));
 const result=mergeDelta(cache,{records:[r('cards','a','2',{gross:[3]}),r('cards','c','1')],removed:[r('cards','b','1')],order:[['cards','a'],['cards','c'],['courses','x']]});
 assert.deepEqual(result,[r('cards','a','2',{gross:[3]}),r('cards','c','1'),original[2]]);
 assert.deepEqual(versionManifest(result),[{kind:'cards',record_id:'a',version:'2'},{kind:'cards',record_id:'c',version:'1'},{kind:'courses',record_id:'x',version:'7'}]);
 assert.equal(cache.get(recordKey(original[0])).data.gross[0],4);
});
test('time deadlines and fallback',()=>{
 const now=new Date('2027-01-01T10:00:00Z');
 assert.equal(nextCheck({comps:[],leagues:[]},now),'2027-01-01T10:15:00.000Z');
 assert.equal(nextCheck({comps:[{ends:'2027-01-01T10:03:00Z',resultsEmbargo:{releaseAt:'2027-01-01T10:02:00Z'}}],leagues:[{matchplay:{fixtures:[{expiresAt:'2027-01-01T10:01:00Z'}]}}]},now),'2027-01-01T10:01:00.000Z');
});
