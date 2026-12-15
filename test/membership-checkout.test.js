import test from 'node:test';
import assert from 'node:assert/strict';
import {createBilling,BillingConflict} from '../supabase/functions/ggc-membership/billing.js';

function fixture(tier=2,renewal='manual',failure=null){
 const order={id:'00000000-0000-4000-a000-000000000001',state:'pending',tier,renewal,expires_at:new Date(Date.now()+3600000).toISOString(),session_id:null};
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

function switchFixture({status='open',paid=false,expireFails=false,customer='cus_qa',live=true,sessionId='cs_old',oldTier=3,requestedTier=2}={}){
 const timeline=[],orders=[{id:'old',user_id:'qa',tier:oldTier,renewal:'manual',state:'pending',session_id:sessionId,expires_at:new Date(Date.now()+3600000).toISOString()}];
 const settings={payments_enabled:true,enforcement_enabled:false,clock_paused_at:new Date().toISOString(),clock_transition:null};
 const client={from(table){let patch,filters=[];const q=new Proxy({}, {get:(_,method)=>method==='then'?resolve=>Promise.resolve().then(()=>{
  let data;
  if(table==='ggc_billing_orders'){
   const rows=orders.filter(o=>filters.every(([k,v])=>(o[k]??null)===v));
   if(patch){for(const row of rows)Object.assign(row,patch);if(patch.state==='expired')timeline.push('retire');}
   data=rows[0]||null;
  }else data=table==='ggc_billing_accounts'?{customer_id:'cus_qa'}:table==='ggc_membership_settings'?settings:null;
  return {data,error:null};
 }).then(resolve):(...args)=>{if(method==='update')patch=args[0];if(method==='eq'||method==='is')filters.push(args);return q}});return q},rpc:async()=>{
  timeline.push('reserve');let order=orders.find(o=>o.state==='pending');
  if(!order){order={id:'new',user_id:'qa',tier:requestedTier,renewal:'manual',state:'pending',session_id:null,expires_at:new Date(Date.now()+3600000).toISOString()};orders.push(order)}
  return {data:order,error:null};
 }};
 const stripe={prices:{retrieve:async()=>({livemode:true,active:true,currency:'gbp',unit_amount:requestedTier===2?599:899,recurring:null})},checkout:{sessions:{
  retrieve:async()=>{timeline.push('retrieve');return {id:sessionId,customer,livemode:live,client_reference_id:'old',status,payment_status:paid?'paid':'unpaid',url:'https://checkout.stripe.com/old'}},
  expire:async()=>{timeline.push('expire');if(expireFails)throw Error('Checkout completed during expiry');status='expired';return {status}},
  create:async()=>{timeline.push('create');return {id:'cs_new',status:'open',url:'https://checkout.stripe.com/new'}}
 }}};
 const config={appUrl:'https://example.test',livemode:true,prices:{[requestedTier+'_manual']:'price_qa'}};
 return {timeline,orders,run:()=>createBilling(client,stripe,config)({action:'checkout',tier:requestedTier,renewal:'manual'},{id:'qa'})};
}
for(const [oldTier,requestedTier] of [[3,2],[2,3]])test(`unpaid ${oldTier} checkout closes before switching to ${requestedTier}`,async()=>{
 const f=switchFixture({oldTier,requestedTier});assert.deepEqual(await f.run(),{url:'https://checkout.stripe.com/new'});
 assert.deepEqual(f.timeline,['retrieve','expire','retire','reserve','create']);assert.equal(f.orders[0].state,'expired');assert.equal(f.orders[1].tier,requestedTier);
});
test('same-plan retry reuses the open checkout without retiring it',async()=>{
 const f=switchFixture({requestedTier:3});assert.deepEqual(await f.run(),{url:'https://checkout.stripe.com/old'});assert.equal(f.timeline.includes('expire'),false);assert.equal(f.timeline.includes('create'),false);
});
test('expired Stripe checkout can be replaced even for the same plan',async()=>{
 const f=switchFixture({status:'expired',requestedTier:3});await f.run();assert.equal(f.timeline.includes('expire'),false);assert.equal(f.orders[0].state,'expired');assert.equal(f.orders[1].state,'pending');
});
test('an uncreated reservation does not trap the customer in the wrong plan',async()=>{
 const f=switchFixture({sessionId:null});await f.run();assert.deepEqual(f.timeline,['retire','reserve','create']);
});
for(const options of [{status:'complete'},{paid:true},{expireFails:true}])test('checkout completion or an expiry race never opens a second payment '+JSON.stringify(options),async()=>{
 const f=switchFixture(options);await assert.rejects(f.run(),BillingConflict);assert.equal(f.orders[0].state,'pending');assert.equal(f.timeline.includes('reserve'),false);assert.equal(f.timeline.includes('create'),false);
});
for(const options of [{customer:'other'},{live:false}])test('switching validates existing Checkout ownership and mode '+JSON.stringify(options),async()=>{
 const f=switchFixture(options);await assert.rejects(f.run(),/ownership/);assert.equal(f.timeline.includes('expire'),false);assert.equal(f.timeline.includes('create'),false);
});
