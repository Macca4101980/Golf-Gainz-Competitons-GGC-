import {createUpgradeBilling} from '../_shared/membership-upgrade.js';
const check=r=>{if(r.error)throw Error(r.error.message||'Billing request failed');return r.data};
export class BillingConflict extends Error{}
export function createBilling(client,stripe,config){const upgrades=createUpgradeBilling(client,stripe,config);return async(body,user)=>{
 if(['upgrade_quote','upgrade_checkout'].includes(body.action))return upgrades(body,user);
 const base=new URL(config.appUrl);if(base.protocol!=='https:')throw Error('Secure return URL required');
 let account=check(await client.from('ggc_billing_accounts').select('*').eq('user_id',user.id).maybeSingle());
 if(body.action==='portal'){
  if(!account)throw Error('No billing account exists yet.');
  const session=await stripe.billingPortal.sessions.create({customer:account.customer_id,return_url:base.origin});return {url:session.url};
 }
 if(![2,3].includes(body.tier)||!['manual','automatic'].includes(body.renewal))throw Error('Choose a membership and renewal option.');
 const settings=check(await client.from('ggc_membership_settings').select('enforcement_enabled,clock_paused_at,clock_transition').eq('singleton',true).single());
 if(settings.clock_transition)throw Error('The membership master switch is changing. Please try again shortly.');
 if(body.renewal==='automatic'&&settings.clock_paused_at)throw Error('Automatic renewal is available when membership timers are running. Choose manual payment to hold a year for launch.');
 const price=config.prices[`${body.tier}_${body.renewal}`];if(!price)throw Error('This plan is not configured yet.');
 // Validate the catalog before any checkout can be charged.
 const catalog=await stripe.prices.retrieve(price);
 if(catalog.livemode!==config.livemode||!catalog.active||catalog.currency!=='gbp'||catalog.unit_amount!==(body.tier===2?599:899)||(body.renewal==='automatic'?(catalog.recurring?.interval!=='year'||catalog.recurring.interval_count!==1):!!catalog.recurring))throw Error('The Stripe price does not match this membership.');
 // An unpaid Checkout is replaceable, but Stripe must close the old payment
 // page before the database reservation is released. A completed checkout
 // always waits for webhook fulfilment instead of opening a second payment.
 const pending=check(await client.from('ggc_billing_orders').select('*').eq('user_id',user.id).eq('state','pending').maybeSingle());
 if(pending){
  let replace=pending.tier!==body.tier||pending.renewal!==body.renewal;
  if(pending.session_id){
   const previous=await stripe.checkout.sessions.retrieve(pending.session_id);
   const customer=typeof previous.customer==='string'?previous.customer:previous.customer?.id;
   if(!account||customer!==account.customer_id||previous.client_reference_id!==pending.id||previous.livemode!==config.livemode)throw Error('Checkout ownership mismatch.');
   if(previous.status==='complete'||previous.payment_status==='paid')throw new BillingConflict('Your previous checkout has completed. Refresh membership while the payment is confirmed; do not pay again.');
   if(previous.status==='expired')replace=true;
   else if(previous.status==='open'&&replace){
    try{await stripe.checkout.sessions.expire(previous.id)}catch{throw new BillingConflict('Your previous checkout changed while switching plans. Refresh membership before trying again.');}
   }else if(previous.status!=='open')throw new BillingConflict('Your previous checkout is still being confirmed. Refresh membership before trying again.');
  }
  if(replace){
  let retire=client.from('ggc_billing_orders').update({state:'expired'}).eq('id',pending.id).eq('user_id',user.id).eq('state','pending');
  retire=pending.session_id?retire.eq('session_id',pending.session_id):retire.is('session_id',null);
  check(await retire);
  }
 }
 const row=check(await client.from('ggc_memberships').select('valid_until').eq('user_id',user.id).maybeSingle());
 if(body.renewal==='automatic'&&Date.parse(row?.valid_until)>Date.now()&&Date.parse(row.valid_until)<=Date.now()+48*3600000)throw Error('Use manual renewal until this membership expires, or enable automatic renewal more than 48 hours before expiry.');
 const order=check(await client.rpc('ggc_reserve_checkout',{p_user:user.id,p_tier:body.tier,p_renewal:body.renewal}));
 if(order.session_id){const session=await stripe.checkout.sessions.retrieve(order.session_id);if(session.status==='open'&&session.url)return {url:session.url};throw Error('Checkout has finished. Refresh your membership.');}
 if(!account){
  const customer=await stripe.customers.create({email:user.email},{idempotencyKey:`ggc-customer-${user.id}`});
  check(await client.from('ggc_billing_accounts').upsert({user_id:user.id,customer_id:customer.id},{onConflict:'user_id'}));account={customer_id:customer.id};
 }
 const expires=Math.floor(Date.parse(order.expires_at)/1000);
 const params={automatic_tax:{enabled:false},managed_payments:{enabled:false},mode:body.renewal==='automatic'?'subscription':'payment',customer:account.customer_id,line_items:[{price,quantity:1}],success_url:base.origin+'/?ggc_membership=returned',cancel_url:base.origin+'/?ggc_membership=cancelled',expires_at:expires,client_reference_id:order.id,integration_identifier:'ggc_membership_'+order.id.replace(/[^a-z]/g,'').padEnd(8,'a').slice(0,8)};
 if(body.renewal==='automatic'&&row?.valid_until&&Date.parse(row.valid_until)>Date.now()+48*3600000)params.subscription_data={trial_end:Math.floor(Date.parse(row.valid_until)/1000)};

 let session;
 try{session=await stripe.checkout.sessions.create(params,{idempotencyKey:`ggc-checkout-${order.id}`})}catch(error){
  // Stripe rejected these parameters before creating a session. Release the
  // reservation so choosing another plan does not remain blocked for an hour.
  // An uncertain network/server result keeps the order and idempotency key.
  if(['StripeInvalidRequestError','StripePermissionError'].includes(error.type))check(await client.from('ggc_billing_orders').update({state:'expired'}).eq('id',order.id).eq('state','pending').is('session_id',null));
  throw error;
 }
 check(await client.from('ggc_billing_orders').update({session_id:session.id}).eq('id',order.id));
 const after=check(await client.from('ggc_membership_settings').select('enforcement_enabled,clock_paused_at,clock_transition,payments_enabled').eq('singleton',true).single());
 const savedOrder=check(await client.from('ggc_billing_orders').select('state').eq('id',order.id).single());
 if(!after.payments_enabled||after.clock_transition||(body.renewal==='automatic'&&after.clock_paused_at)||savedOrder.state!=='pending'){
  if(session.status==='open')await stripe.checkout.sessions.expire(session.id);
  throw Error('The membership master switch changed during checkout. Refresh and try again.');
 }
 return {url:session.url};
};}
