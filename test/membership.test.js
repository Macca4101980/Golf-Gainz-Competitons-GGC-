import test from 'node:test';
import assert from 'node:assert/strict';
import {membershipStatus,mayCreateMembershipFeature} from '../src/membership.js';
import {BillingConflict} from '../supabase/functions/ggc-membership/billing.js';
import {membershipHandler} from '../supabase/functions/ggc-membership/handler.js';
import {stripeWebhookHandler} from '../supabase/functions/ggc-stripe-webhook/handler.js';
const now=Date.parse('2026-12-14T12:00:00Z');
test('membership expiry changes permissions without mutating persisted records',()=>{
 const row={tier:3,valid_until:'2026-12-14T12:00:00Z',auto_renew:true},before=JSON.stringify(row);
 assert.equal(membershipStatus(row,now-1).tier,3);assert.equal(membershipStatus(row,now).tier,1);
 assert.equal(membershipStatus(row,now).autoRenew,false);assert.equal(JSON.stringify(row),before);
 assert.equal(membershipStatus({tier:3,complimentary:true,valid_until:null},now).unlimited,true);
 assert.equal(membershipStatus({tier:3,complimentary:false,valid_until:null},now).tier,1);
});
test('all creation features follow tier matrix, switch and fresh expiry',()=>{
 for(const feature of ['group','standalone','league','linked','tour','knockout'])for(const tier of [1,2,3]){
 const row={tier,valid_until:'2027-01-01T00:00:00Z'},required=['group','standalone'].includes(feature)?2:3;
 assert.equal(mayCreateMembershipFeature({settings:{enforcement_enabled:true},row,feature,now}),tier>=required);
 assert.equal(mayCreateMembershipFeature({settings:{enforcement_enabled:false},row,feature,now}),true);
 assert.equal(mayCreateMembershipFeature({settings:{},row,feature,now}),false);
 assert.equal(mayCreateMembershipFeature({settings:{enforcement_enabled:true},row:{...row,valid_until:'2025-01-01'},feature,now}),false);
 }
 assert.equal(mayCreateMembershipFeature({feature:'anything',platformAdmin:true}),false);
});
function query(result,onCall=()=>{}){const q=new Proxy({}, {get:(_,name)=>name==='then'?(resolve)=>Promise.resolve(result).then(resolve):(...args)=>{onCall(name,args);return q}});return q;}
const request=body=>new Request('https://example.test',{method:'POST',headers:{authorization:'Bearer token'},body:JSON.stringify(body)});
function client({isAdmin=false,payments=false,authError=false}={}){const writes=[];return {writes,auth:{getUser:async()=>authError?{error:Error('invalid')}:{data:{user:{id:'5630395f-6cea-4109-9bac-e8f4bae34dfd',email_confirmed_at:'today'}}}},from:table=>query({data:table==='ggc_platform_admins'?(isAdmin?{user_id:'admin'}:null):table==='ggc_membership_settings'?{payments_enabled:payments}:null,error:null,count:0},(method,args)=>{if(['insert','update','upsert'].includes(method))writes.push({table,method,args})}),rpc:async()=>({data:null,error:null})};}
test('membership endpoint requires verified login and fresh platform-admin lookup',async()=>{
 const unauth=membershipHandler(client({authError:true}));assert.equal((await unauth(request({action:'search',query:'test'}))).status,401);
 const ordinary=membershipHandler(client());assert.equal((await ordinary(request({action:'search',query:'test',platformAdmin:true}))).status,403);
 assert.equal((await ordinary(new Request('https://example.test',{method:'POST',body:'{}'}))).status,401);
});
test('payment switch blocks checkout before billing is called',async()=>{
 let calls=0;const c=client(),handler=membershipHandler(c,{billing:async()=>{calls++;return {url:'bad'}}});
 assert.equal((await handler(request({action:'checkout',tier:3,renewal:'automatic'}))).status,409);assert.equal(calls,0);assert.equal(c.writes.length,0);
});
test('support report validates content and ignores forged account ownership',async()=>{
 const c=client(),handler=membershipHandler(c),body={action:'submit_ticket',requestId:'96be2db4-3ca9-47d9-b578-919c14d68ef0',userId:'forged',category:'problem',subject:'Test issue',message:'This is a disposable test report.'};
 assert.equal((await handler(request({...body,message:'short'}))).status,400);
 assert.equal((await handler(request(body))).status,200);assert.equal(c.writes[0].args[0].user_id,'5630395f-6cea-4109-9bac-e8f4bae34dfd');
});
function webhookFixture({type='invoice.paid',status='paid',amount=899,signatureValid=true,mode=false,currency='gbp'}={}){
 const fulfilled=[],updates=[],order={id:'order',user_id:'user',tier:3,renewal:'automatic'},account={user_id:'user',customer_id:'cus_1',subscription_id:'sub_1'};
 const db={from:table=>query({data:table==='ggc_billing_accounts'?account:table==='ggc_billing_orders'?order:table==='ggc_membership_settings'?{clock_paused_at:null,clock_request:null,updated_at:'fixture'}:null,error:null},(method,args)=>{if(['update','upsert'].includes(method))updates.push({table,args})}),rpc:async(name,args)=>{fulfilled.push({name,args});return {data:'2027-12-14',error:null}}};
 const sub={id:'sub_1',customer:'cus_1',status:'active',cancel_at_period_end:false,items:{data:[{price:{id:'price_auto'}}]}};
 const invoice={id:'in_1',customer:'cus_1',parent:{subscription_details:{subscription:'sub_1'}},status,amount_paid:amount,currency,billing_reason:'subscription_cycle',status_transitions:{paid_at:1797249600},lines:{data:[{quantity:1,pricing:{price_details:{price:'price_auto'}}}],has_more:false}};
 const event={id:'evt_1',type,livemode:mode,created:1797249600,data:{object:type.startsWith('invoice')?invoice:sub}};
 const stripe={webhooks:{constructEventAsync:async()=>{if(!signatureValid)throw Error('bad signature');return event}},invoices:{retrieve:async()=>invoice},subscriptions:{retrieve:async()=>sub},checkout:{sessions:{list:async()=>({data:[{id:'cs_1'}]})}}};
 return {handler:stripeWebhookHandler(db,stripe,{secret:'test-fixture',livemode:false,prices:{'3_automatic':'price_auto'}}),fulfilled,updates,invoice,sub,stripe};
}
test('signed paid invoice with current Stripe schema grants one year via atomic database primitive',async()=>{
 const f=webhookFixture();const result=await f.handler(request({}));assert.equal(result.status,200);assert.equal(f.fulfilled.length,1);assert.equal(f.fulfilled[0].args.p_payment,'invoice:in_1');assert.equal(f.fulfilled[0].args.p_amount,899);assert.equal(f.fulfilled[0].args.p_user,'user');
});
for(const [label,options,expected] of [['invalid signature',{signatureValid:false},400],['wrong environment',{mode:true},400],['unpaid invoice',{status:'open'},200],['zero-value trial',{amount:0},200],['failed renewal',{type:'invoice.payment_failed'},200]])test(`${label} never grants paid membership`,async()=>{
 const f=webhookFixture(options);assert.equal((await f.handler(request({}))).status,expected);assert.equal(f.fulfilled.length,0);
});
test('unexpected invoice prices fail for retry without granting membership',async()=>{
 const f=webhookFixture();f.invoice.lines.data[0].pricing.price_details.price='wrong_price';assert.equal((await f.handler(request({}))).status,500);assert.equal(f.fulfilled.length,0);
});
test('cancelling renewal clears renewal flag while preserving paid expiry',async()=>{
 const f=webhookFixture({type:'customer.subscription.updated'});f.sub.cancel_at_period_end=true;assert.equal((await f.handler(request({}))).status,200);const change=f.updates.find(row=>row.table==='ggc_memberships').args[0];assert.equal(change.auto_renew,false);assert.equal(Object.hasOwn(change,'valid_until'),false);
});

test('billing portal remains available when new purchases are switched off',async()=>{
 let calls=0;const handler=membershipHandler(client(),{billing:async body=>{assert.equal(body.action,'portal');calls++;return {url:'https://billing.stripe.com/test'}}});
 assert.equal((await handler(request({action:'portal'}))).status,200);assert.equal(calls,1);
});

test('a completed-checkout conflict gives a safe visible explanation instead of a generic error',async()=>{
 const handler=membershipHandler(client({payments:true}),{billing:async()=>{throw new BillingConflict('Your previous checkout has completed. Refresh membership while the payment is confirmed; do not pay again.')}});
 const result=await handler(request({action:'checkout',tier:2,renewal:'manual'}));
 assert.equal(result.status,409);assert.match((await result.json()).error,/do not pay again/);
});
