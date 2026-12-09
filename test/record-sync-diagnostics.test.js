import test from 'node:test';
import assert from 'node:assert/strict';
import {createRecordSyncDiagnostics} from '../src/recordSyncDiagnostics.js';

test('sync reports contain private failure metadata without raw errors or scores',async()=>{
 const calls=[],report=createRecordSyncDiagnostics({rpc:async(...args)=>{calls.push(args);return {data:1}}},{now:()=>Date.parse('2026-12-09T23:00:00Z'),makeId:()=>'incident'});
 const error=Object.assign(Error('GGC_VERSION_CONFLICT SECRET_TOKEN scores [8,9]'),{failedRecords:[{kind:'comps',id:'old-week'}],savedCount:2});
 assert.equal(await report({userId:'me',error,result:{conflicts:['comps/old-week/roundGroups deletion requires review'],conflictDetails:[{localScore:'SECRET_SCORE'}]}}),true);
 const [rpc,args]=calls[0];assert.equal(rpc,'ggc_save_record');assert.equal(args.p_data.scope,'user');assert.equal(args.p_data.userId,'me');
 assert.deepEqual(args.p_data.value.codes,['GGC_VERSION_CONFLICT']);assert.equal(args.p_data.value.savedCount,2);
 assert.doesNotMatch(JSON.stringify(args),/SECRET|scores \[/);
 assert.equal(await report({userId:'me',error,result:{conflicts:['comps/old-week/roundGroups deletion requires review']}}),false);
 assert.equal(calls.length,1);
});

test('diagnostics cannot block saving and are bounded per signed-in session',async()=>{
 let count=0;const report=createRecordSyncDiagnostics({rpc:async()=>{count++;throw Error('offline')}},{makeId:()=>String(count)});
 assert.equal(await report({error:Error('failure')}),false);
 for(let i=0;i<10;i++)assert.equal(await report({userId:'me',phase:'attempt-'+i,error:Error('GGC_ACCESS_DENIED')}),false);
 assert.equal(count,5);
});
