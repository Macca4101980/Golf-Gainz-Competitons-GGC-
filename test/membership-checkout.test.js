import test from 'node:test';
import assert from 'node:assert/strict';
import {createBilling} from '../supabase/functions/ggc-membership/billing.js';

function fixture(tier=2,renewal='manual',failure=null){
 const order={id:'00000000-0000-4000-a000-000000000001',state:'pending',expires_at:new Date(Date.now()+3600000).toISOString(),session_id:null};
 const settings={payments_enabled:true,enforcement_enabled:renewal==='automatic',clock_paused_at:renewal==='automatic'?null:new Date().toISOString(),clock_transition:null};
 const calls=[],config={appUrl:'https://example.test',livemode:true,prices:{[tier+'_'+renewal]:'price_qa'}};
 const client={from(table){let patch;const q=new Proxy({}, {get:(_,method)=>method==='then'?resolve=>Promise.resolve().then(()=>{
  if(table==='ggc_billing_orders'&&patch)Object.assign(order,patch);
  return {data:table==='ggc_billing_accounts'?{customer_id:'cus_qa'}:table==='ggc_membership_settings'?settings:table==='ggc_memberships'?null:order,error:null};
 }).then(resolve):(...args)=>{if(method==='update')patch=args[0];return q}});return q},rpc:async()=>({data:order,error:null})};
 const stripe={prices:{retrieve:async()=>({livemode:true,active:true,currency:'gbp',unit_amount:tier===2?599:899,recurring:renewal==='automatic'?{interval:'year',interval_count:1}:null})},checkout:{sessions:{create:async(params,options)=>{
  calls.push({params,options});
  if(params.managed_payments?.enabled!==false)throw Object.assign(Error('Managed Payments default conflicts with tax settings'),{type:'StripeInvalidRequestError'});
  if(failure)throw failure;
  return {id:'cs_qa',status:'open',url:'https://checkout.stripe.com/qa'};
 }}}};
 return {order,calls,run:()=>createBilling(client,stripe,config)({action:'checkout',tier,renewal},{id:'qa',email:'qa@example.test'})};
}
for(const tier of [2,3])for(const renewal of ['manual','automatic'])test(`${tier} ${renewal} explicitly uses standard Checkout even when Managed Payments defaults on`,async()=>{
 const f=fixture(tier,renewal);assert.deepEqual(await f.run(),{url:'https://checkout.stripe.com/qa'});
 const {params}=f.calls[0];assert.deepEqual(params.managed_payments,{enabled:false});assert.deepEqual(params.automatic_tax,{enabled:false});assert.equal(params.mode,renewal==='manual'?'payment':'subscription');assert.equal(f.order.session_id,'cs_qa');
});
for(const type of ['StripeInvalidRequestError','StripePermissionError'])test(type+' releases a definitively rejected checkout reservation',async()=>{
 const f=fixture(2,'manual',Object.assign(Error('Rejected'),{type}));await assert.rejects(f.run(),/Rejected/);assert.equal(f.order.state,'expired');assert.equal(f.order.session_id,null);
});
test('uncertain network failures preserve checkout idempotency and reservation',async()=>{
 const f=fixture(2,'manual',Object.assign(Error('Connection interrupted'),{type:'StripeConnectionError'}));await assert.rejects(f.run(),/Connection/);assert.equal(f.order.state,'pending');assert.equal(f.calls[0].options.idempotencyKey,'ggc-checkout-'+f.order.id);
});
