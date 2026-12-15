import test from 'node:test';
import assert from 'node:assert/strict';
import {membershipStatus} from '../src/membership.js';
import {syncStripeClock,clockIsPaused,createClockControl,reconcileStripeClock} from '../supabase/functions/_shared/membership-clock.js';
import {membershipHandler} from '../supabase/functions/ggc-membership/handler.js';

const now=Date.parse('2026-12-15T12:00:00Z'),day=86400000;
test('paid time freezes across wall-clock expiry and resumes without reviving expired members',()=>{
 const row={tier:3,valid_until:'2026-12-10T12:00:00Z',clock_paused_at:'2026-12-01T12:00:00Z'};
 const before=JSON.stringify(row),a=membershipStatus(row,now),b=membershipStatus(row,now+90*day);
 assert.equal(a.tier,3);assert.equal(a.paused,true);assert.equal(a.remainingMs,9*day);assert.equal(b.remainingMs,a.remainingMs);
 assert.equal(Date.parse(b.projectedUntil)-Date.parse(a.projectedUntil),90*day);assert.equal(JSON.stringify(row),before);
 assert.equal(membershipStatus({...row,clock_paused_at:'2026-12-11T12:00:00Z'},now).tier,1);
 assert.equal(membershipStatus({...row,clock_paused_at:null},now).expired,true);
});
test('unlimited complimentary access and free membership never acquire expiring timers',()=>{
 assert.equal(membershipStatus({tier:3,complimentary:true,valid_until:null,clock_paused_at:'2026-12-01'},now).unlimited,true);
 assert.equal(membershipStatus({tier:3,complimentary:true,valid_until:null},now).paused,false);
 assert.equal(membershipStatus(null,now).tier,1);
});
test('resume transition does not let webhook updates re-pause a resumed subscription',()=>{
 assert.equal(clockIsPaused({clock_paused_at:'2026-12-01'}),true);
 assert.equal(clockIsPaused({clock_paused_at:'2026-12-01',clock_transition:'resume'}),false);
 assert.equal(clockIsPaused({clock_paused_at:null}),false);
});

function stripeFixture(overrides={}){
 const calls=[],sub={id:'sub_qa',customer:'cus_qa',livemode:false,status:'active',cancel_at:null,cancel_at_period_end:false,items:{data:[{quantity:1,price:{id:'price_qa'}}]},pause_collection:null,...overrides};
 const stripe={subscriptions:{retrieve:async()=>structuredClone(sub),update:async(id,patch,options)=>{calls.push({id,patch,options});Object.assign(sub,patch);if(patch.pause_collection==='')sub.pause_collection=null;if(patch.trial_end)sub.status='trialing';return structuredClone(sub)}},invoices:{list:async()=>({data:[]})}};
 const account={user_id:'qa',customer_id:'cus_qa',subscription_id:sub.id,clock_collection_paused:false};
 const config={livemode:false,prices:{'3_automatic':'price_qa'}};
 return {sub,stripe,account,config,calls};
}
test('pause collection voids future invoices without charges, cancellation or prorations',async()=>{
 const f=stripeFixture(),r=await syncStripeClock(null,f.stripe,f.config,f.account,{requestId:'first-pause'});
 assert.equal(r.paused,true);assert.deepEqual(f.calls[0].patch,{pause_collection:{behavior:'void'},proration_behavior:'none',metadata:{ggc_clock_pause_owner:'qa'}});
 assert.equal(Object.hasOwn(f.calls[0].patch,'cancel_at_period_end'),false);
});
test('resume carries renewal to the exact preserved expiry with no proration',async()=>{
 const f=stripeFixture({pause_collection:{behavior:'void'}}),resumeAt=new Date(Date.now()+100*day).toISOString();f.account.clock_collection_paused=true;
 const r=await syncStripeClock(null,f.stripe,f.config,f.account,{requestId:'resume',resumeAt});
 assert.equal(r.paused,false);assert.deepEqual(f.calls[0].patch,{pause_collection:'',trial_end:Math.ceil(Date.parse(resumeAt)/1000),proration_behavior:'none',metadata:{ggc_clock_pause_owner:''}});
 await syncStripeClock(null,f.stripe,f.config,f.account,{requestId:'resume',resumeAt});assert.equal(f.calls.length,1,'Retry must not repeat the Stripe change');
});
test('different pause cycles use different Stripe idempotency keys',async()=>{
 const f=stripeFixture();await syncStripeClock(null,f.stripe,f.config,f.account,{requestId:'cycle-one'});
 f.sub.pause_collection=null;await syncStripeClock(null,f.stripe,f.config,f.account,{requestId:'cycle-two'});
 assert.notEqual(f.calls[0].options.idempotencyKey,f.calls[1].options.idempotencyKey);
});
for(const patch of [{cancel_at_period_end:true},{cancel_at:1999999999},{status:'canceled'}])test('master resume preserves customer cancellation '+JSON.stringify(patch),async()=>{
 const f=stripeFixture({...patch,pause_collection:{behavior:'void'}});f.account.clock_collection_paused=true;
 await syncStripeClock(null,f.stripe,f.config,f.account,{resumeAt:new Date(Date.now()+30*day).toISOString()});assert.equal(f.calls.length,0);
});
for(const patch of [{customer:'wrong'},{livemode:true},{items:{data:[{quantity:1,price:{id:'wrong'}}]}},{items:{data:[{quantity:2,price:{id:'price_qa'}}]}},{status:'past_due'},{pending_update:{}},{schedule:'sched_external'},{pause_collection:{behavior:'keep_as_draft'}}])test('unsafe billing state cannot be silently changed '+JSON.stringify(patch),async()=>{
 const f=stripeFixture(patch);await assert.rejects(syncStripeClock(null,f.stripe,f.config,f.account));assert.equal(f.calls.length,0);
});
test('existing unpaid invoices block a pause without forgiving debt or starting retries',async()=>{
 const f=stripeFixture();f.stripe.invoices.list=async()=>({data:[{amount_remaining:899}]});await assert.rejects(syncStripeClock(null,f.stripe,f.config,f.account),/outstanding/);assert.equal(f.calls.length,0);
});
test('failed Stripe synchronization never commits the master switch',async()=>{
 const f=stripeFixture({status:'past_due'}),rpc=[];
 const settings={clock_request:'req',clock_transition:'pause',clock_paused_at:'2026-12-01',updated_at:'qa'},base=clockDatabase(f,settings,null);
 const db={from:table=>table==='ggc_billing_orders'?({select(){return this},eq(){return this},limit:async()=>({data:[],error:null})}):base.from(table),rpc:async(name)=>{rpc.push(name);return {data:name==='ggc_begin_membership_clock'?{done:false,settings}:[f.account],error:null}}};
 await assert.rejects(createClockControl(db,f.stripe,f.config)({enabled:false,requestId:'req'},{id:'admin'}),/billing review/);assert.equal(rpc.includes('ggc_finish_membership_clock'),false);
});
test('ordinary verified users cannot invoke master switches by forging an admin field',async()=>{
 const q={select(){return this},eq(){return this},maybeSingle:async()=>({data:null,error:null})};let calls=0;
 const handler=membershipHandler({auth:{getUser:async()=>({data:{user:{id:'ordinary',email_confirmed_at:'yes'}}})},from:()=>q},{clockControl:async()=>{calls++}});
 for(const action of ['switch_clock','switch_payments']){
  const r=await handler(new Request('https://example.test',{method:'POST',headers:{authorization:'Bearer fixture'},body:JSON.stringify({action,enabled:true,platformAdmin:true})}));assert.equal(r.status,403);
 }
 assert.equal(calls,0);
});

function clockDatabase(f,settings,member){
 return {from(table){let patch;const q=new Proxy({}, {get:(_,name)=>name==='then'?resolve=>Promise.resolve().then(()=>{
  if(table==='ggc_billing_accounts'&&patch)Object.assign(f.account,patch);
  return {data:structuredClone(table==='ggc_membership_settings'?settings:table==='ggc_billing_accounts'?f.account:table==='ggc_memberships'?member:{started_at:new Date().toISOString()}),error:null};
 }).then(resolve):(...args)=>{if(name==='update')patch=args[0];return q}});return q}};
}
test('a late paused webhook rechecks the switch and repairs a concurrent resume',async()=>{
 const f=stripeFixture(),settings={clock_paused_at:'2026-12-01',clock_request:null,updated_at:'before'},member={valid_until:new Date(Date.now()+100*day).toISOString(),clock_paused_at:null};
 const update=f.stripe.subscriptions.update;
 f.stripe.subscriptions.update=async(...args)=>{const result=await update(...args);if(args[1].pause_collection?.behavior==='void'){settings.clock_paused_at=null;settings.updated_at='after'}return result};
 const result=await reconcileStripeClock(clockDatabase(f,settings,member),f.stripe,f.config,'qa');
 assert.equal(result.paused,false);assert.equal(f.sub.pause_collection,null);assert.equal(f.calls.length,2);assert.equal(f.account.clock_collection_paused,false);
});
test('a subscription arriving during resume is aligned before the switch can finish',async()=>{
 const f=stripeFixture(),settings={clock_paused_at:'2026-12-01',clock_request:'operation',clock_transition:'resume',updated_at:'version'},member={valid_until:new Date(Date.now()+100*day).toISOString(),clock_paused_at:new Date().toISOString()};
 await reconcileStripeClock(clockDatabase(f,settings,member),f.stripe,f.config,'qa');
 assert.equal(f.calls.length,2);assert.equal(f.sub.pause_collection,null);assert.equal(f.account.clock_collection_paused,false);
});

test('Stripe pause succeeds before database confirmation: retry recovers owned pause',async()=>{
 const f=stripeFixture();
 await syncStripeClock(null,f.stripe,f.config,f.account,{requestId:'interrupted'});
 assert.equal(f.account.clock_collection_paused,false);
 const r=await syncStripeClock(null,f.stripe,f.config,f.account,{requestId:'interrupted'});
 assert.equal(r.paused,true);assert.equal(f.calls.length,1);
 const resumed=await syncStripeClock(null,f.stripe,f.config,f.account,{requestId:'resume-recovery',resumeAt:new Date(Date.now()+100*day).toISOString()});
 assert.equal(resumed.paused,false);assert.equal(f.sub.metadata.ggc_clock_pause_owner,'');
});
