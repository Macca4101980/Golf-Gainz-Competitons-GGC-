const cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, x-client-info, apikey, content-type','Access-Control-Allow-Methods':'POST, OPTIONS'};
const json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,'Content-Type':'application/json'}});
const uuid=value=>typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
const checked=result=>{if(result.error)throw new Error('Membership service could not complete the request.');return result.data};
export function membershipHandler(client,{billing=null}={}){return async request=>{
 if(request.method==='OPTIONS')return new Response('ok',{headers:cors});
 if(request.method!=='POST')return json({error:'Method not allowed'},405);
 try{
  const token=(request.headers.get('authorization')||'').replace(/^Bearer\s+/i,'');
  if(!token)return json({error:'Sign in to manage membership.'},401);
  const auth=await client.auth.getUser(token);
  if(auth.error||!auth.data?.user||!auth.data.user.email_confirmed_at)return json({error:'Sign in with a verified email.'},401);
  if(Number(request.headers.get('content-length'))>15000)return json({error:'Request too large.'},413);
  const raw=await request.text();if(raw.length>15000)return json({error:'Request too large.'},413);
  const body=JSON.parse(raw),user=auth.data.user;
  if(['checkout','portal'].includes(body.action)){
   const settings=checked(await client.from('ggc_membership_settings').select('payments_enabled').eq('singleton',true).single());
   if(body.action==='checkout'&&!settings?.payments_enabled)return json({error:'Payments are currently switched off.'},409);
   if(!billing)return json({error:'Secure checkout is not configured yet.'},503);
   return json(await billing(body,user));
  }
  if(body.action==='submit_ticket'){
   if(!uuid(body.requestId)||!['problem','suggestion','save_failed'].includes(body.category)||typeof body.subject!=='string'||body.subject.trim().length<3||body.subject.length>150||typeof body.message!=='string'||body.message.trim().length<10||body.message.length>5000)return json({error:'Add a subject and at least 10 characters describing the issue.'},400);
   const prior=checked(await client.from('ggc_support_tickets').select('id,user_id').eq('id',body.requestId).maybeSingle());
   if(prior)return prior.user_id===user.id?json({id:prior.id}):json({error:'Request mismatch.'},409);
   const recent=await client.from('ggc_support_tickets').select('id',{count:'exact',head:true}).eq('user_id',user.id).gte('created_at',new Date(Date.now()-3600000).toISOString());
   checked(recent);if(recent.count>=10)return json({error:'Please wait before sending another report.'},429);
   checked(await client.from('ggc_support_tickets').insert({id:body.requestId,user_id:user.id,category:body.category,subject:body.subject.trim(),message:body.message.trim()}));
   return json({id:body.requestId});
  }
  const admin=checked(await client.from('ggc_platform_admins').select('user_id').eq('user_id',user.id).maybeSingle());
  if(!admin)return json({error:'Platform administrator access is required.'},403);
  if(body.action==='search'){
   if(typeof body.query!=='string'||body.query.trim().length<3||body.query.length>150)return json({error:'Enter at least 3 characters of a name or email.'},400);
   return json({users:checked(await client.rpc('ggc_membership_user_search',{p_query:body.query.trim()}))});
  }
  if(body.action==='member_details'){
   if(!uuid(body.userId))return json({error:'Choose an account.'},400);
   const [ledger,audit]=await Promise.all([
    client.from('ggc_membership_ledger').select('event_key,tier,source,paid_at,previous_until,new_until').eq('user_id',body.userId).order('paid_at',{ascending:false}).limit(50),
    client.from('ggc_membership_audit').select('action,reason,created_at,after_state').eq('user_id',body.userId).order('created_at',{ascending:false}).limit(50)
   ]);return json({ledger:checked(ledger),audit:checked(audit)});
  }
  if(body.action==='grant'){
   if(!uuid(body.userId)||!uuid(body.requestId)||![2,3].includes(body.tier)||typeof body.unlimited!=='boolean'||typeof body.reason!=='string'||body.reason.trim().length<3||body.reason.length>1000||(!body.unlimited&&(!Number.isFinite(Date.parse(body.until))||Date.parse(body.until)<=Date.now())))return json({error:'Choose a tier, future expiry (or unlimited) and reason.'},400);
   const result=await client.rpc('ggc_admin_membership',{p_actor:user.id,p_user:body.userId,p_tier:body.tier,p_until:body.unlimited?null:body.until,p_unlimited:body.unlimited,p_reason:body.reason.trim(),p_request:body.requestId});
   if(result.error){const message=result.error.message||'';return json({error:message.includes('shorten')?'The grant must preserve the current tier and remaining membership time.':message.includes('Cancel automatic')?'Cancel automatic renewal in Stripe before replacing membership.':'The complimentary membership could not be saved.'},409)}
   return json({membership:result.data});
  }
  if(body.action==='metrics'){
   const now=new Date().toISOString(),soon=new Date(Date.now()+30*86400000).toISOString();
   const queries=[
    client.from('ggc_memberships').select('user_id',{count:'exact',head:true}).or(`valid_until.gt.${now},and(complimentary.eq.true,valid_until.is.null)`),
    client.from('ggc_memberships').select('user_id',{count:'exact',head:true}).gt('valid_until',now).lte('valid_until',soon),
    client.from('ggc_memberships').select('user_id',{count:'exact',head:true}).lte('valid_until',now),
    client.from('ggc_memberships').select('user_id',{count:'exact',head:true}).eq('auto_renew',true).gt('valid_until',now),
    client.from('ggc_support_tickets').select('id',{count:'exact',head:true}).neq('status','resolved')
   ];const results=await Promise.all(queries);results.forEach(checked);
   return json(Object.fromEntries(['active','expiring','expired','autoRenew','openTickets'].map((k,i)=>[k,results[i].count])));
  }
  if(body.action==='diagnostics'){
   const result=checked(await client.from('ggc_records').select('data,updated_at').eq('kind','appFields').contains('data',{field:'syncDiagnostic'}).order('updated_at',{ascending:false}).limit(30));
   return json({diagnostics:(result||[]).map(row=>({userId:row.data?.userId,updatedAt:row.updated_at,...row.data?.value}))});
  }
  if(body.action==='billing_reviews'){
   return json({events:checked(await client.from('ggc_billing_events').select('event_id,type,object_id,user_id,created_at').eq('review_required',true).order('created_at',{ascending:false}).limit(50))});
  }
  if(body.action==='tickets'){
   const page=Number.isInteger(body.page)&&body.page>=0?Math.min(body.page,10000):0;
   return json({tickets:checked(await client.from('ggc_support_tickets').select('*').order('created_at',{ascending:false}).range(page*30,page*30+29))});
  }
  if(body.action==='update_ticket'){
   if(!uuid(body.ticketId)||!['open','investigating','resolved'].includes(body.status)||typeof body.note!=='string'||body.note.length>5000)return json({error:'Invalid support update.'},400);
   checked(await client.rpc('ggc_update_support',{p_actor:user.id,p_ticket:body.ticketId,p_status:body.status,p_note:body.note}));return json({ok:true});
  }
  return json({error:'Unknown membership action.'},400);
 }catch{return json({error:'The request could not be completed. Please refresh and try again.'},400)}
};}
