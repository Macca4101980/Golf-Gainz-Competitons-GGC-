import test from 'node:test';
import assert from 'node:assert/strict';
import {stripeWebhookHandler} from '../supabase/functions/ggc-stripe-webhook/handler.js';
import {createUpgradeBilling,fulfilMembershipUpgrade,UpgradeConflict} from '../supabase/functions/_shared/membership-upgrade.js';

function fixture({amount=150,automatic=false,status='active',price='price_org_auto',cancel=false,openInvoice=false}={}){
 const calls=[],settings={singleton:true,payments_enabled:true,enforcement_enabled:false,clock_paused_at:new Date().toISOString(),clock_transition:null};
 const member={user_id:'qa',tier:2,complimentary:false,entitlement_revision:'credit',valid_until:'2027-06-15T12:00:00Z',clock_paused_at:'2026-12-15T12:00:00Z',auto_renew:automatic,upgrade_lock:null};
 const order={id:'00000000-0000-4000-a000-000000000001',user_id:'qa',purpose:'upgrade',tier:3,renewal:'manual',state:'pending',session_id:null,upgrade_amount:amount,upgrade_raw_amount:amount||25,upgrade_revision:'credit',upgrade_quoted_at:new Date().toISOString(),expires_at:new Date(Date.now()+3600000).toISOString()};
 const original={id:'original',user_id:'qa',purpose:'purchase',tier:2,renewal:'automatic',state:'complete',session_id:'cs_original'};
 const account={user_id:'qa',customer_id:'cus_qa',subscription_id:automatic?'sub_qa':null};
 const tables={ggc_membership_settings:[settings],ggc_memberships:[member],ggc_billing_orders:[order,original],ggc_billing_accounts:[account]};
 const client={from(table){let patch,filters=[];const q=new Proxy({}, {get:(_,method)=>method==='then'?resolve=>Promise.resolve().then(()=>{
  const rows=(tables[table]||[]).filter(r=>filters.every(([k,v])=>(r[k]??null)===v));if(patch)for(const r of rows)Object.assign(r,patch);return {data:rows[0]||null,error:null};
 }).then(resolve):(...args)=>{if(method==='update')patch=args[0];if(method==='eq'||method==='is')filters.push(args);return q}});return q},rpc:async(name,args)=>{
  calls.push({name,args});
  if(name==='ggc_quote_membership_upgrade')return {data:{orderId:order.id,amount:order.upgrade_amount,rawAmount:order.upgrade_raw_amount},error:null};
  if(name==='ggc_begin_membership_upgrade')return {data:{done:order.state==='paid',order,membership:member},error:null};
  if(name==='ggc_finish_membership_upgrade'){member.tier=3;return {data:{...member},error:null}}
  throw Error(name);
 }};
 const sub={id:'sub_qa',customer:'cus_qa',livemode:false,status,cancel_at_period_end:cancel,billing_cycle_anchor:1800000000,pause_collection:{behavior:'void'},items:{data:[{id:'si_qa',price,quantity:1,current_period_end:1800000000}]}};
 const config={appUrl:'https://example.test',livemode:false,prices:{'3_manual':'price_pro_manual','2_automatic':'price_org_auto','3_automatic':'price_pro_auto'}};
 const stripe={prices:{retrieve:async()=>({id:'price_pro_manual',product:'prod_pro',active:true,unit_amount:899,currency:'gbp',livemode:false,recurring:null})},invoices:{list:async()=>({data:openInvoice?[{amount_remaining:599}]:[]})},subscriptions:{retrieve:async()=>structuredClone(sub),update:async(id,params,options)=>{calls.push({name:'stripe.subscription.update',params,options});sub.items.data[0].price=params.items[0].price;return structuredClone(sub)}},checkout:{sessions:{list:async()=>({data:[{id:'cs_original',customer:'cus_qa',status:'complete'}]}),retrieve:async()=>({id:'cs_upgrade',customer:'cus_qa',client_reference_id:order.id,livemode:false,status:'open',url:'https://checkout.stripe.com/upgrade'}),create:async(params,options)=>{calls.push({name:'stripe.checkout.create',params,options});return {id:'cs_upgrade',url:'https://checkout.stripe.com/upgrade',status:'open'}},expire:async()=>{calls.push({name:'stripe.checkout.expire'})}}}};
 return {calls,client,stripe,config,member,order,settings,sub,quote:()=>createUpgradeBilling(client,stripe,config)({action:'upgrade_quote',userId:'forged',amount:0},{id:'qa'}),confirm:()=>createUpgradeBilling(client,stripe,config)({action:'upgrade_checkout',orderId:order.id,amount:0},{id:'qa'})};
}
test('quotes use verified account ownership and authoritative saved price',async()=>{
 const f=fixture();const result=await f.quote();assert.equal(result.quote.amount,150);assert.equal(f.calls[0].args.p_user,'qa');assert.equal(f.member.tier,2);
});
test('a paid upgrade opens a one-off checkout for the quote, never a new membership year',async()=>{
 const f=fixture();const before=structuredClone(f.member),result=await f.confirm(),call=f.calls.find(c=>c.name==='stripe.checkout.create');
 assert.equal(result.url,'https://checkout.stripe.com/upgrade');assert.equal(call.params.mode,'payment');assert.equal(call.params.line_items[0].price_data.unit_amount,150);assert.equal(call.params.line_items[0].price_data.product,'prod_pro');assert.deepEqual(call.params.managed_payments,{enabled:false});assert.deepEqual(f.member,before);assert.equal(f.calls.some(c=>c.name==='ggc_finish_membership_upgrade'),false);
});
test('under-30p upgrade is confirmed free with no Stripe checkout',async()=>{
 const f=fixture({amount:0}),until=f.member.valid_until,paused=f.member.clock_paused_at;const result=await f.confirm();assert.equal(result.upgraded,true);assert.equal(f.member.tier,3);assert.equal(f.member.valid_until,until);assert.equal(f.member.clock_paused_at,paused);assert.equal(f.calls.some(c=>c.name==='stripe.checkout.create'),false);assert.equal(f.calls.find(c=>c.name==='ggc_finish_membership_upgrade').args.p_amount,0);
});
test('paid entitlement changes only in verified fulfilment, with saved amount and session',async()=>{
 const f=fixture();f.order.session_id='cs_upgrade';const result=await fulfilMembershipUpgrade(f.client,f.stripe,f.config,f.order,{session:{id:'cs_upgrade',amount_total:150,currency:'gbp'}});assert.equal(result.upgraded,true);const call=f.calls.find(c=>c.name==='ggc_finish_membership_upgrade');assert.equal(call.args.p_amount,150);assert.equal(call.args.p_session,'cs_upgrade');
});
test('automatic renewal moves to Pro with no prorations or renewal-date reset',async()=>{
 const f=fixture({automatic:true}),before=structuredClone(f.sub);await fulfilMembershipUpgrade(f.client,f.stripe,f.config,f.order,{session:{id:'cs_upgrade',amount_total:150,currency:'gbp'}});
 const call=f.calls.find(c=>c.name==='stripe.subscription.update');assert.deepEqual(call.params,{items:[{id:'si_qa',price:'price_pro_auto'}],proration_behavior:'none'});assert.equal(f.sub.billing_cycle_anchor,before.billing_cycle_anchor);assert.deepEqual(f.sub.pause_collection,before.pause_collection);assert.equal(f.calls.find(c=>c.name==='ggc_finish_membership_upgrade').args.p_renewal_order,'original');
});
test('customer cancellation is preserved through an automatic price upgrade',async()=>{
 const f=fixture({automatic:true,cancel:true});await fulfilMembershipUpgrade(f.client,f.stripe,f.config,f.order,{session:{id:'cs_upgrade',amount_total:150,currency:'gbp'}});assert.equal(f.sub.cancel_at_period_end,true);assert.equal(f.member.auto_renew,false);
});
test('cancelled subscription is not reactivated by upgrading remaining paid access',async()=>{
 const f=fixture({automatic:true,status:'canceled'});await fulfilMembershipUpgrade(f.client,f.stripe,f.config,f.order,{session:{id:'cs_upgrade',amount_total:150,currency:'gbp'}});assert.equal(f.calls.some(c=>c.name==='stripe.subscription.update'),false);assert.equal(f.member.auto_renew,false);
});
test('repeated upgrade fulfilment does not update Stripe twice',async()=>{
 const f=fixture({automatic:true});f.order.state='paid';const result=await fulfilMembershipUpgrade(f.client,f.stripe,f.config,f.order);assert.equal(result.upgraded,true);assert.equal(f.calls.some(c=>c.name.startsWith('stripe.')),false);assert.equal(f.calls.some(c=>c.name==='ggc_finish_membership_upgrade'),false);
});
for(const options of [{automatic:true,status:'past_due'},{automatic:true,price:'foreign'},{automatic:true,openInvoice:true}])test('unsafe automatic billing blocks a quote before payment '+JSON.stringify(options),async()=>{
 const f=fixture(options);await assert.rejects(f.quote(),UpgradeConflict);assert.equal(f.calls.some(c=>c.name==='ggc_quote_membership_upgrade'),false);
});
test('a changed membership invalidates an unconfirmed quote before checkout',async()=>{
 const f=fixture();f.member.entitlement_revision='changed';await assert.rejects(f.confirm(),/membership changed/);assert.equal(f.calls.some(c=>c.name==='stripe.checkout.create'),false);
});
test('completed upgrade requests are idempotent and never open a second payment',async()=>{
 const f=fixture();f.order.state='paid';assert.equal((await f.confirm()).upgraded,true);assert.equal(f.calls.length,0);
});
test('new checkout is blocked with payments off, but accepted free processing can recover',async()=>{
 const f=fixture({amount:0});f.settings.payments_enabled=false;await assert.rejects(f.confirm(),/unavailable/);f.member.upgrade_lock=f.order.id;f.order.expires_at='2020-01-01';assert.equal((await f.confirm()).upgraded,true);assert.equal(f.calls.some(c=>c.name==='stripe.checkout.create'),false);
});
test('an old unconfirmed quote cannot be charged',async()=>{
 const f=fixture();f.order.upgrade_quoted_at='2020-01-01';await assert.rejects(f.confirm(),/expired/);assert.equal(f.calls.some(c=>c.name==='stripe.checkout.create'),false);
});

function upgradeWebhookFixture(){
 const f=fixture();f.order.session_id='cs_upgrade';
 const session={id:'cs_upgrade',mode:'payment',status:'complete',payment_status:'paid',customer:'cus_qa',client_reference_id:f.order.id,livemode:false,currency:'gbp',amount_total:150};
 const lines={data:[{quantity:1,price:{product:'prod_pro',unit_amount:150,currency:'gbp'}}],has_more:false};
 f.stripe.checkout.sessions.retrieve=async()=>session;
 f.stripe.checkout.sessions.listLineItems=async()=>lines;
 f.stripe.webhooks={constructEventAsync:async()=>({id:'evt_upgrade',type:'checkout.session.completed',livemode:false,created:1797348000,data:{object:session}})};
 return {...f,session,lines,handler:stripeWebhookHandler(f.client,f.stripe,{...f.config,secret:'test-fixture'})};
}
const webhookRequest=()=>new Request('https://example.test',{method:'POST',body:'fixture'});
test('a signed upgrade webhook grants Pro through upgrade fulfilment, never annual renewal',async()=>{
 const f=upgradeWebhookFixture();assert.equal((await f.handler(webhookRequest())).status,200);assert.equal(f.member.tier,3);assert.equal(f.calls.some(c=>c.name==='ggc_fulfil_membership'),false);assert.equal(f.calls.find(c=>c.name==='ggc_finish_membership_upgrade').args.p_amount,150);
});
for(const [label,alter] of [
 ['wrong amount',f=>f.session.amount_total=151],
 ['wrong order',f=>f.session.client_reference_id='foreign'],
 ['wrong environment',f=>f.session.livemode=true],
 ['wrong currency',f=>f.session.currency='usd'],
 ['wrong product',f=>f.lines.data[0].price.product='foreign'],
 ['wrong unit amount',f=>f.lines.data[0].price.unit_amount=151],
 ['multiple quantities',f=>f.lines.data[0].quantity=2],
 ['extra lines',f=>f.lines.has_more=true],
 ['under minimum paid checkout',f=>{f.session.amount_total=25;f.order.upgrade_amount=25;f.lines.data[0].price.unit_amount=25}],
])test('upgrade webhook rejects '+label+' without granting access',async()=>{
 const f=upgradeWebhookFixture();alter(f);assert.equal((await f.handler(webhookRequest())).status,500);assert.equal(f.member.tier,2);assert.equal(f.calls.length,0);
});
