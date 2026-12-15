const check=r=>{if(r.error)throw Error(r.error.message||'Membership clock could not be updated.');return r.data};
const id=value=>typeof value==='string'?value:value?.id;
export const clockIsPaused=settings=>!!settings?.clock_paused_at&&settings.clock_transition!=='resume';

export async function syncStripeClock(client,stripe,config,account,{resumeAt=null,requestId='webhook'}={}){
 const sub=await stripe.subscriptions.retrieve(account.subscription_id);
 if(id(sub.customer)!==account.customer_id||sub.livemode!==config.livemode)throw Error('Stripe membership ownership or environment mismatch.');
 const items=sub.items?.data||[];
 if(items.length!==1||items[0].quantity!==1||!Object.entries(config.prices).some(([key,value])=>key.endsWith('_automatic')&&id(items[0].price)===value))throw Error('Unexpected recurring membership price.');
 if(['canceled','incomplete_expired'].includes(sub.status))return {sub,paused:false};
 if(!['active','trialing'].includes(sub.status)||sub.pending_update||sub.schedule)throw Error('A subscription needs billing review before the master switch can finish.');
 const open=await stripe.invoices.list({subscription:sub.id,status:'open',limit:100});
 if(open.has_more||open.data.some(invoice=>invoice.amount_remaining>0))throw Error('Resolve an outstanding renewal invoice before changing the membership clock.');
 const key=`ggc-clock-${requestId}-${sub.id}-${resumeAt||'pause'}`;
 const ownedPause=account.clock_collection_paused===true||sub.metadata?.ggc_clock_pause_owner===account.user_id;
 if(sub.pause_collection&&!ownedPause)throw Error('This subscription was paused outside GGC and needs review.');
 if(resumeAt===null){
  const next=sub.pause_collection?.behavior==='void'?sub:await stripe.subscriptions.update(sub.id,{pause_collection:{behavior:'void'},proration_behavior:'none',metadata:{ggc_clock_pause_owner:account.user_id}},{idempotencyKey:key});
  if(next.pause_collection?.behavior!=='void')throw Error('Stripe renewal collection has not paused.');
  return {sub:next,paused:true};
 }
 // A customer cancellation is never undone by a platform-wide resume.
 if(sub.cancel_at_period_end||sub.cancel_at)return {sub,paused:ownedPause};
 if(!ownedPause)throw Error('This subscription has no GGC pause to resume.');
 const end=Math.ceil(Date.parse(resumeAt)/1000),now=Math.floor(Date.now()/1000);
 if(!Number.isFinite(end)||end<=now||end>now+730*86400)throw Error('The carried-forward renewal date needs billing review.');
 const next=!sub.pause_collection&&sub.trial_end===end?sub:await stripe.subscriptions.update(sub.id,{pause_collection:'',trial_end:end,proration_behavior:'none',metadata:{ggc_clock_pause_owner:''}},{idempotencyKey:key});
 if(next.pause_collection||next.trial_end!==end||!['trialing','active'].includes(next.status))throw Error('Stripe renewal date has not been carried forward.');
 return {sub:next,paused:false};
}

// Webhooks and repeated master-switch requests can overlap. Persist each Stripe
// result before rereading the clock, and reconcile again if the switch changed.
export async function reconcileStripeClock(client,stripe,config,userId){
 for(let attempt=0;attempt<4;attempt++){
  const settings=check(await client.from('ggc_membership_settings').select('*').eq('singleton',true).single());
  const account=check(await client.from('ggc_billing_accounts').select('*').eq('user_id',userId).single());
  let resumeAt=null,result;
  if(clockIsPaused(settings)){
   result=await syncStripeClock(client,stripe,config,account,{requestId:settings.clock_request||settings.clock_paused_at});
  }else if(settings.clock_transition==='resume'&&!account.clock_collection_paused&&!['canceled','incomplete_expired'].includes(account.subscription_status)){
   // Close a late checkout/webhook race before aligning its renewal date.
   result=await syncStripeClock(client,stripe,config,account,{requestId:settings.clock_request+'-align'});
   check(await client.from('ggc_billing_accounts').update({clock_collection_paused:result.paused,subscription_status:result.sub.status}).eq('user_id',userId).eq('subscription_id',account.subscription_id));
   continue;
  }else if(account.clock_collection_paused){
   const member=check(await client.from('ggc_memberships').select('valid_until,clock_paused_at').eq('user_id',userId).maybeSingle());
   if(member?.valid_until){
    let shift=0;
    if(settings.clock_transition==='resume'&&member.clock_paused_at){
     const operation=check(await client.from('ggc_membership_switch_audit').select('started_at').eq('id',settings.clock_request).single());
     shift=Math.max(0,Date.parse(operation.started_at)-Date.parse(member.clock_paused_at));
    }
    resumeAt=new Date(Date.parse(member.valid_until)+shift).toISOString();
   }
   if(!resumeAt&&!['canceled','incomplete_expired'].includes(account.subscription_status))throw Error('Waiting for the paid membership before resuming renewal.');
   result=await syncStripeClock(client,stripe,config,account,{resumeAt,requestId:settings.clock_request||settings.updated_at});
  }else{
   result={sub:await stripe.subscriptions.retrieve(account.subscription_id),paused:false};
  }
  check(await client.from('ggc_billing_accounts').update({clock_collection_paused:result.paused,subscription_status:result.sub.status}).eq('user_id',userId).eq('subscription_id',account.subscription_id));
  const after=check(await client.from('ggc_membership_settings').select('*').eq('singleton',true).single());
  if(after.updated_at===settings.updated_at&&after.clock_request===settings.clock_request)return {...result,settings:after,resumeAt};
 }
 throw Error('The master switch changed during Stripe synchronization. Retry.');
}

async function closePendingCheckouts(client,stripe){
 const orders=check(await client.from('ggc_billing_orders').select('*').eq('state','pending').limit(20))||[];
 for(const order of orders){
  if(order.session_id){
   const session=await stripe.checkout.sessions.retrieve(order.session_id);
   if(session.client_reference_id!==order.id)throw Error('Checkout ownership mismatch.');
   if(session.status==='open')await stripe.checkout.sessions.expire(session.id);
   if(session.status==='complete'&&session.subscription){
    const sub=await stripe.subscriptions.retrieve(id(session.subscription));
    const account=check(await client.from('ggc_billing_accounts').select('*').eq('user_id',order.user_id).single());
    if(account.customer_id!==id(session.customer)||id(sub.customer)!==account.customer_id)throw Error('Checkout account mismatch.');
    if(account.subscription_id&&account.subscription_id!==sub.id&&!['canceled','incomplete_expired'].includes(account.subscription_status))throw Error('Conflicting subscriptions need review.');
    check(await client.from('ggc_billing_accounts').update({subscription_id:sub.id,subscription_status:sub.status}).eq('user_id',order.user_id));
   }
  }
  check(await client.from('ggc_billing_orders').update({state:'expired'}).eq('id',order.id).eq('state','pending'));
 }
}

export function createClockControl(client,stripe,config){return async(body,user)=>{
 const started=check(await client.rpc('ggc_begin_membership_clock',{p_actor:user.id,p_enabled:body.enabled,p_request:body.requestId}));
 if(started.done)return started;
 const settings=started.settings,requestId=settings.clock_request;
 await closePendingCheckouts(client,stripe);
 const work=check(await client.rpc('ggc_membership_clock_work',{p_request:requestId}))||[];
 for(const account of work){
  if(settings.clock_transition==='resume'&&!account.resume_at&&!['canceled','incomplete_expired'].includes(account.subscription_status))throw Error('Waiting for the paid membership to be confirmed before resuming renewal.');
  const result=await reconcileStripeClock(client,stripe,config,account.user_id);
  check(await client.from('ggc_billing_accounts').update({clock_sync_request:requestId,clock_synced_subscription:account.subscription_id,clock_resume_at:account.resume_at,clock_collection_paused:result.paused,subscription_status:result.sub.status}).eq('user_id',account.user_id).eq('subscription_id',account.subscription_id));
 }
 return check(await client.rpc('ggc_finish_membership_clock',{p_actor:user.id,p_request:requestId}));
};}
