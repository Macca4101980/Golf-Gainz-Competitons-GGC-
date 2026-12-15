const checked=r=>{if(r.error)throw Error(r.error.message||'Upgrade could not be completed.');return r.data};
const id=v=>typeof v==='string'?v:v?.id;
export class UpgradeConflict extends Error{}
const queryOrder=(client,user,orderId)=>client.from('ggc_billing_orders').select('*').eq('id',orderId).eq('user_id',user).eq('purpose','upgrade').single();

async function renewalContext(client,stripe,config,userId){
 const account=checked(await client.from('ggc_billing_accounts').select('*').eq('user_id',userId).maybeSingle());
 if(!account?.subscription_id)return {account};
 const sub=await stripe.subscriptions.retrieve(account.subscription_id);
 if(id(sub.customer)!==account.customer_id||sub.livemode!==config.livemode)throw Error('Subscription ownership mismatch.');
 if(['canceled','incomplete_expired'].includes(sub.status))return {account,sub};
 const items=sub.items?.data||[];
 if(!['active','trialing'].includes(sub.status)||sub.pending_update||sub.schedule||items.length!==1||items[0].quantity!==1||![config.prices['2_automatic'],config.prices['3_automatic']].includes(id(items[0].price)))throw new UpgradeConflict('Manage your current Stripe subscription before upgrading.');
 const invoices=await stripe.invoices.list({subscription:sub.id,status:'open',limit:100});
 if(invoices.has_more||invoices.data.some(i=>i.amount_remaining>0))throw new UpgradeConflict('Resolve your outstanding renewal invoice before upgrading.');
 const sessions=await stripe.checkout.sessions.list({subscription:sub.id,limit:1});
 const original=sessions.data[0];if(!original||id(original.customer)!==account.customer_id||original.status!=='complete')throw Error('Subscription checkout could not be verified.');
 const order=checked(await client.from('ggc_billing_orders').select('*').eq('session_id',original.id).eq('user_id',userId).eq('renewal','automatic').eq('purpose','purchase').single());
 if(order.state==='pending')checked(await client.from('ggc_billing_orders').update({state:'complete'}).eq('id',order.id).eq('state','pending'));
 return {account,sub,order};
}

export async function fulfilMembershipUpgrade(client,stripe,config,order,{session=null,paidAt=new Date().toISOString()}={}){
 const prepared=checked(await client.rpc('ggc_begin_membership_upgrade',{p_user:order.user_id,p_order:order.id}));
 if(prepared.done)return {upgraded:true,membership:prepared.membership};
 const context=await renewalContext(client,stripe,config,order.user_id);
 if(context.sub&&!['canceled','incomplete_expired'].includes(context.sub.status)){
  const before=context.sub,item=before.items.data[0];
  const next=id(item.price)===config.prices['3_automatic']?before:await stripe.subscriptions.update(before.id,{items:[{id:item.id,price:config.prices['3_automatic']}],proration_behavior:'none'},{idempotencyKey:'ggc-upgrade-renewal-'+order.id});
  if(id(next.items?.data?.[0]?.price)!==config.prices['3_automatic']||next.billing_cycle_anchor!==before.billing_cycle_anchor||next.items.data[0].current_period_end!==item.current_period_end)throw Error('Upgrade renewal date needs review.');
 }
 if(context.sub){const renewing=['active','trialing'].includes(context.sub.status)&&!context.sub.cancel_at_period_end&&!context.sub.cancel_at;checked(await client.from('ggc_memberships').update({auto_renew:renewing}).eq('user_id',order.user_id));}
 const membership=checked(await client.rpc('ggc_finish_membership_upgrade',{p_user:order.user_id,p_order:order.id,p_session:session?.id||null,p_amount:session?session.amount_total:0,p_currency:session?session.currency:'gbp',p_paid_at:paidAt,p_renewal_order:context.order?.id||null}));
 return {upgraded:true,membership};
}

export function createUpgradeBilling(client,stripe,config){return async(body,user)=>{
 const settings=checked(await client.from('ggc_membership_settings').select('*').eq('singleton',true).single());
 if(body.action==='upgrade_quote'){
  if(!settings.payments_enabled||settings.clock_transition)throw new UpgradeConflict('Membership checkout is temporarily unavailable. Refresh and try again.');
  await renewalContext(client,stripe,config,user.id);
  try{return {quote:checked(await client.rpc('ggc_quote_membership_upgrade',{p_user:user.id}))}}catch{throw new UpgradeConflict('An active paid Organiser membership and no other unfinished checkout are required. Refresh membership and try again.');}
 }
 if(body.action!=='upgrade_checkout'||typeof body.orderId!=='string'||!/^[0-9a-f-]{36}$/i.test(body.orderId))throw new UpgradeConflict('Request a new upgrade quote.');
 const order=checked(await queryOrder(client,user.id,body.orderId));
 if(order.state==='paid')return {upgraded:true};
 const member=checked(await client.from('ggc_memberships').select('*').eq('user_id',user.id).single());
 // A previously accepted free upgrade can finish after a transient Stripe error,
 // even if a master switch changed or its original quote has since expired.
 if(order.upgrade_amount===0&&member.upgrade_lock===order.id)return fulfilMembershipUpgrade(client,stripe,config,order);
 if(!settings.payments_enabled||settings.clock_transition)throw new UpgradeConflict('Membership checkout is temporarily unavailable. Refresh and try again.');
 if(order.state!=='pending'||Date.parse(order.expires_at)<=Date.now())throw new UpgradeConflict('This upgrade quote has expired. Request a new quote.');
 if(order.session_id){
  const session=await stripe.checkout.sessions.retrieve(order.session_id);
  if(session.client_reference_id!==order.id||session.livemode!==config.livemode)throw Error('Upgrade checkout mismatch.');
  if(session.status==='open'&&session.url)return {url:session.url};
  throw new UpgradeConflict('Refresh membership while your previous checkout is confirmed.');
 }
 if(Date.parse(order.upgrade_quoted_at)<Date.now()-15*60000)throw new UpgradeConflict('This upgrade quote has expired. Request a new quote.');
 if(member.entitlement_revision!==order.upgrade_revision||member.tier!==2||member.complimentary)throw new UpgradeConflict('Your membership changed. Request a new upgrade quote.');
 if(order.upgrade_amount===0)return fulfilMembershipUpgrade(client,stripe,config,order);
 if(!Number.isInteger(order.upgrade_amount)||order.upgrade_amount<30)throw Error('Unexpected upgrade amount.');
 const context=await renewalContext(client,stripe,config,user.id);
 let account=context.account;
 if(!account){const customer=await stripe.customers.create({email:user.email},{idempotencyKey:'ggc-customer-'+user.id});checked(await client.from('ggc_billing_accounts').upsert({user_id:user.id,customer_id:customer.id},{onConflict:'user_id'}));account={customer_id:customer.id};}
 const catalog=await stripe.prices.retrieve(config.prices['3_manual']);
 if(catalog.livemode!==config.livemode||catalog.currency!=='gbp'||catalog.unit_amount!==899||!catalog.active||catalog.recurring)throw Error('Pro price could not be verified.');
 const params={mode:'payment',customer:account.customer_id,managed_payments:{enabled:false},automatic_tax:{enabled:false},line_items:[{price_data:{currency:'gbp',unit_amount:order.upgrade_amount,product:id(catalog.product)},quantity:1}],client_reference_id:order.id,success_url:config.appUrl+'/?ggc_membership=returned',cancel_url:config.appUrl+'/?ggc_membership=cancelled',expires_at:Math.floor(Date.parse(order.expires_at)/1000),integration_identifier:'ggc_upgrade_'+order.id.replace(/[^a-z]/g,'').padEnd(8,'a').slice(0,8)};
 let session;try{session=await stripe.checkout.sessions.create(params,{idempotencyKey:'ggc-upgrade-'+order.id})}catch(error){if(['StripeInvalidRequestError','StripePermissionError'].includes(error.type))checked(await client.from('ggc_billing_orders').update({state:'expired'}).eq('id',order.id).eq('state','pending').is('session_id',null));throw error;}
 checked(await client.from('ggc_billing_orders').update({session_id:session.id}).eq('id',order.id));
 const after=checked(await client.from('ggc_membership_settings').select('*').eq('singleton',true).single());
 const saved=checked(await queryOrder(client,user.id,order.id));
 const current=checked(await client.from('ggc_memberships').select('entitlement_revision').eq('user_id',user.id).single());
 if(!after.payments_enabled||after.clock_transition||saved.state!=='pending'||current.entitlement_revision!==order.upgrade_revision){if(session.status==='open')await stripe.checkout.sessions.expire(session.id);throw new UpgradeConflict('Membership changed during checkout. Request a new quote.');}
 return {url:session.url};
};}
