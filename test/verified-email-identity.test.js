import test from 'node:test';
import assert from 'node:assert/strict';
import {normaliseIdentityEmail,verifyAndMergeAccounts,identityErrorMessage,isExistingEmailError,isIdentityNetworkError} from '../src/verifiedEmailIdentity.js';
import {accountMergeHandler} from '../supabase/functions/ggc-account-merge/handler.js';

test('identity email matching uses exact normalized addresses',()=>{
 assert.equal(normaliseIdentityEmail('  Colin@EXAMPLE.com '),'colin@example.com');
 assert.notEqual(normaliseIdentityEmail('colin+golf@example.com'),normaliseIdentityEmail('colin@example.com'));
 assert.ok(isExistingEmailError({code:'email_exists'}));
 assert.ok(isIdentityNetworkError({message:'TypeError: Failed to fetch'}));
 assert.equal(isIdentityNetworkError({message:'GGC_INVITATION_EMAIL_MISMATCH'}),false);
 assert.match(identityErrorMessage({message:'GGC_INVITATION_EMAIL_MISMATCH'}),/protected by a different email/);
});
function clientFixture({invalidCode=false,pending=false,saveFails=false}={}){
 const calls=[];
 const verificationClient={auth:{verifyOtp:async input=>{calls.push(['verify',input]);return invalidCode?{error:Error('Invalid code')}:{data:{session:{access_token:'target-proof',refresh_token:'target-refresh'}}}}}};
 const client={functions:{invoke:async(name,input)=>{calls.push(['merge',name,input]);return{data:{complete:!pending,needsReview:pending}}}},auth:{setSession:async session=>{calls.push(['switch',session]);return{}}}};
 const beforeMerge=async()=>{calls.push(['flush']);if(saveFails)throw Error('Pending scores could not be saved')};
 return {calls,verificationClient,client,beforeMerge};
}
test('verify email, flush scores, merge, then switch to the surviving account',async()=>{
 const f=clientFixture();await verifyAndMergeAccounts({...f,email:' TARGET@example.com ',code:'123456'});
 assert.deepEqual(f.calls.map(x=>x[0]),['verify','flush','merge','switch']);
 assert.equal(f.calls[2][2].body.targetAccessToken,'target-proof');
});
test('invalid codes and unsaved scores prevent merging',async()=>{
 for(const options of[{invalidCode:true},{saveFails:true}]){const f=clientFixture(options);await assert.rejects(verifyAndMergeAccounts({...f,email:'a@example.com',code:'bad'}));assert.ok(!f.calls.some(x=>x[0]==='merge'))}
});
test('a review keeps both sessions and accounts separate',async()=>{
 const f=clientFixture({pending:true});const result=await verifyAndMergeAccounts({...f,email:'a@example.com',code:'123456'});
 assert.equal(result.needsReview,true);assert.ok(!f.calls.some(x=>x[0]==='switch'));
});
function edgeFixture(overrides={}){
 const calls=[];const source={id:'source',email:'old@example.com',email_confirmed_at:'2026-01-01',last_sign_in_at:new Date().toISOString()};
 const target={id:'target',email:'target@example.com',email_confirmed_at:'2026-01-01',last_sign_in_at:new Date().toISOString(),...overrides};
 const admin={auth:{getUser:async token=>({data:{user:token==='source-proof'?source:token==='target-proof'?target:null}}),admin:{updateUserById:async(...v)=>{calls.push(['ban',...v]);return{}},signOut:async(...v)=>{calls.push(['logout',...v]);return{}}}},rpc:async(name,args)=>{calls.push(['rpc',name,args]);return{data:{ok:true,complete:true}}}};
 const request=(body={email:'target@example.com',targetAccessToken:'target-proof'},token='source-proof')=>new Request('https://example.com/merge',{method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify(body)});
 return{calls,handler:accountMergeHandler(admin),request};
}
test('Edge verifies both tokens and exact destination email before calling service-only merge',async()=>{
 const f=edgeFixture();const response=await f.handler(f.request());assert.equal(response.status,200);
 assert.deepEqual(f.calls.map(x=>x[0]),['rpc','ban','logout']);assert.equal(f.calls[0][2].p_source_uid,'source');
});
test('Edge rejects forged, stale, unverified and mismatched ownership proofs',async()=>{
 for(const options of[{email_confirmed_at:null},{last_sign_in_at:'2020-01-01'},{}]){
  const f=edgeFixture(options);const body=Object.keys(options).length?undefined:{email:'different@example.com',targetAccessToken:'target-proof'};
  assert.notEqual((await f.handler(f.request(body))).status,200);assert.equal(f.calls.length,0);
 }
 const f=edgeFixture();assert.equal((await f.handler(f.request(undefined,'forged'))).status,401);assert.equal(f.calls.length,0);
});

test('a completed database merge remains successful if retiring the old auth session needs retrying',async()=>{
 const now=new Date().toISOString();const users={source:{id:'s',email:'s@example.com',email_confirmed_at:now},target:{id:'t',email:'t@example.com',email_confirmed_at:now,last_sign_in_at:now}};
 const admin={auth:{getUser:async token=>({data:{user:users[token]}}),admin:{updateUserById:async()=>{throw Error('Temporary auth outage')}}},rpc:async()=>({data:{complete:true}})};
 const response=await accountMergeHandler(admin)(new Request('https://example.com',{method:'POST',headers:{authorization:'Bearer source'},body:JSON.stringify({email:'t@example.com',targetAccessToken:'target'})}));
 assert.equal(response.status,200);const result=await response.json();assert.equal(result.complete,true);assert.equal(result.oldLoginDisabled,false);
});
