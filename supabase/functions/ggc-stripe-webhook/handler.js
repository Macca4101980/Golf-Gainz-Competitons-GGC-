import {fulfilMembershipUpgrade} from '../_shared/membership-upgrade.js';
import {reconcileStripeClock} from '../_shared/membership-clock.js';
const check=r=>{if(r.error)throw Error('Membership persistence failed');return r.data};
const id=value=>typeof value==='string'?value:value?.id;
export const STRIPE_MEMBERSHIP_EVENTS=Object.freeze(['checkout.session.completed','checkout.session.async_payment_succeeded','checkout.session.expired','checkout.session.async_payment_failed','invoice.paid','invoice.payment_failed','customer.subscription.created','customer.subscription.updated','customer.subscription.deleted','charge.dispute.created','charge.refunded','radar.early_fraud_warning.created']);
export function stripeWebhookHandler(client,stripe,{secret,livemode,prices}){return async request=>{
 if(request.method!=='POST')return new Response('Method not allowed',{status:405});
 if(!secret)return new Response('Webhook is not configured',{status:503});
 let event;try{event=await stripe.webhooks.constructEventAsync(await request.text(),request.headers.get('stripe-signature')||'',secret)}catch{return new Response('Invalid signature',{status:400})}
 if(event.livemode!==livemode)return new Response('Wrong Stripe environment',{status:400});
 if(!STRIPE_MEMBERSHIP_EVENTS.includes(event.type))return new Response('Ignored');
 try{
  let object=event.data.object,account=null;
  const findAccount=async customer=>check(await client.from('ggc_billing_accounts').select('*').eq('customer_id',id(customer)).maybeSingle());
  const syncSubscription=async subscription=>{
   let latest=await stripe.subscriptions.retrieve(id(subscription));
   const owner=await findAccount(latest.customer);if(!owner)throw Error('Unknown billing account');
   // First-class ownership is derived from the Stripe customer, never client metadata.
   const existing=owner.subscription_id&&owner.subscription_id!==latest.id?await stripe.subscriptions.retrieve(owner.subscription_id):null;
   if(existing&&['canceled','incomplete_expired'].includes(latest.status))return owner;
   if(existing&&['active','trialing','past_due','unpaid','incomplete','paused'].includes(existing.status))throw Error('Conflicting subscriptions require review');
   check(await client.from('ggc_billing_accounts').update({subscription_id:latest.id,subscription_status:latest.status,updated_at:new Date().toISOString()}).eq('user_id',owner.user_id));
   const result=await reconcileStripeClock(client,stripe,{livemode,prices},owner.user_id);latest=result.sub;
   const renewing=['active','trialing'].includes(latest.status)&&!latest.cancel_at_period_end&&!latest.cancel_at;
   check(await client.from('ggc_memberships').update({auto_renew:renewing,updated_at:new Date().toISOString()}).eq('user_id',owner.user_id));return owner;
  };
  if(event.type.startsWith('checkout.session.')){
   const session=await stripe.checkout.sessions.retrieve(object.id);
   const order=check(await client.from('ggc_billing_orders').select('*').eq('session_id',session.id).maybeSingle());
   if(!order)return new Response('Unrelated checkout');
   account=await findAccount(session.customer);if(!account||account.user_id!==order.user_id)throw Error('Checkout account mismatch');
   if(session.mode==='subscription'&&session.subscription){await syncSubscription(session.subscription);if(session.status==='complete')check(await client.from('ggc_billing_orders').update({state:'complete'}).eq('id',order.id).eq('state','pending'));}
   if(session.mode==='payment'&&['checkout.session.completed','checkout.session.async_payment_succeeded'].includes(event.type)&&session.payment_status==='paid'){
    const lines=await stripe.checkout.sessions.listLineItems(session.id,{limit:2});
    if(order.purpose==='upgrade'){
     const catalog=await stripe.prices.retrieve(prices['3_manual']);
     if(session.client_reference_id!==order.id||session.livemode!==livemode||session.currency!=='gbp'||session.amount_total!==order.upgrade_amount||order.upgrade_amount<30||lines.data.length!==1||lines.has_more||lines.data[0].quantity!==1||id(lines.data[0].price?.product)!==id(catalog.product)||lines.data[0].price?.unit_amount!==order.upgrade_amount||lines.data[0].price?.currency!=='gbp')throw Error('Unexpected upgrade payment');
     await fulfilMembershipUpgrade(client,stripe,{livemode,prices},order,{session,paidAt:new Date(event.created*1000).toISOString()});
    }else{
    if(lines.data.length!==1||lines.data[0].price?.id!==prices[`${order.tier}_manual`]||lines.data[0].quantity!==1)throw Error('Unexpected checkout price');
    check(await client.rpc('ggc_fulfil_membership',{p_user:order.user_id,p_tier:order.tier,p_payment:`checkout:${session.id}`,p_paid_at:new Date(event.created*1000).toISOString(),p_source:'manual_payment',p_amount:session.amount_total,p_currency:session.currency,p_order:order.id}));
    }
   }else if(['checkout.session.expired','checkout.session.async_payment_failed'].includes(event.type))check(await client.from('ggc_billing_orders').update({state:'expired'}).eq('id',order.id).eq('state','pending'));
  }else if(event.type.startsWith('customer.subscription.')){
   account=await findAccount(object.customer);if(!account)return new Response('Unrelated subscription');
   const items=object.items?.data||[];if(!items.some(item=>Object.values(prices).includes(id(item.price))))return new Response('Unrelated subscription');
   account=await syncSubscription(object.id);
  }else if(event.type.startsWith('invoice.')){
   const invoice=await stripe.invoices.retrieve(object.id);
   account=await findAccount(invoice.customer);if(!account)return new Response('Unrelated invoice');
   const subscription=id(invoice.parent?.subscription_details?.subscription);
   if(!subscription)return new Response('Unrelated invoice');
   const sessions=await stripe.checkout.sessions.list({subscription,limit:1});
   const session=sessions.data[0];if(!session)throw Error('Subscription checkout missing');
   const order=check(await client.from('ggc_billing_orders').select('*').eq('session_id',session.id).maybeSingle());
   if(!order)return new Response('Unrelated subscription');
   if(order.user_id!==account.user_id||order.renewal!=='automatic')throw Error('Invoice account mismatch');
   if(event.type==='invoice.paid'&&invoice.status==='paid'&&invoice.amount_paid>0){
    const prior=check(await client.from('ggc_membership_ledger').select('user_id,tier,source,amount_pence,currency').eq('event_key',`invoice:${invoice.id}`).maybeSingle());
    const tier=prior?.tier||order.entitlement_tier||order.tier,lines=invoice.lines.data;
    if(prior&&(prior.user_id!==account.user_id||prior.source!=='subscription_payment'||prior.amount_pence!==invoice.amount_paid||prior.currency!==invoice.currency))throw Error('Invoice replay mismatch');
    if(invoice.lines.has_more||lines.length!==1||id(lines[0].pricing?.price_details?.price)!==prices[`${tier}_automatic`]||lines[0].quantity!==1||!['subscription_create','subscription_cycle'].includes(invoice.billing_reason))throw Error('Unexpected renewal invoice');
    if(!prior)check(await client.rpc('ggc_fulfil_membership',{p_user:account.user_id,p_tier:tier,p_payment:`invoice:${invoice.id}`,p_paid_at:new Date(invoice.status_transitions.paid_at*1000).toISOString(),p_source:'subscription_payment',p_amount:invoice.amount_paid,p_currency:invoice.currency,p_order:order.id}));
   }
   await syncSubscription(subscription);
  }else{
   // Refunds, disputes and fraud signals are retained for an administrator to
   // review. Access expiry and historical golf data are never erased here.
   const charge=event.type==='charge.refunded'?object:await stripe.charges.retrieve(id(object.charge));
   account=await findAccount(charge.customer);
  }
  check(await client.from('ggc_billing_events').upsert({event_id:event.id,type:event.type,object_id:object.id,user_id:account?.user_id||null,review_required:['invoice.payment_failed','checkout.session.async_payment_failed','charge.dispute.created','charge.refunded','radar.early_fraud_warning.created'].includes(event.type)},{onConflict:'event_id'}));
  return new Response('Received');
 }catch{return new Response('Membership event needs retry',{status:500})}
};}
