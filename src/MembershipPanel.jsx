import React,{useCallback,useEffect,useState} from 'react';
import {ShieldCheck,RefreshCw,CheckCircle2} from 'lucide-react';
import MembershipAdmin from './MembershipAdmin.jsx';
import {MEMBERSHIP_TIERS,membershipStatus,membershipAction} from './membership.js';

const dateLabel=value=>value&&Number.isFinite(Date.parse(value))?new Intl.DateTimeFormat('en-GB',{dateStyle:'long',timeZone:'Europe/London'}).format(new Date(value)):'—';
const shortDate=value=>value&&Number.isFinite(Date.parse(value))?new Intl.DateTimeFormat('en-GB',{day:'2-digit',month:'2-digit',year:'numeric',timeZone:'Europe/London'}).format(new Date(value)):'—';
const price=tier=>tier===1?'Free':'£'+(MEMBERSHIP_TIERS[tier].pence/100).toFixed(2)+' / year';
const tierName=tier=>MEMBERSHIP_TIERS[tier]?.name||'Free';
const features={1:['Join groups and competitions','Enter scores, see results and personal winnings','Manage existing competitions if appointed group admin'],2:['Everything in Free','Create groups and standalone competitions','Manage draws, handicaps and prize money'],3:['Everything in Organiser','Create leagues, Order of Merit and linked competitions','Create multi-round tours and knockout series']};

export default function MembershipPanel({client,userId}){
 const [snapshot,setSnapshot]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[expanded,setExpanded]=useState(false),[panelOpen,setPanelOpen]=useState(false),[renewal,setRenewal]=useState('manual'),[checkoutBusy,setCheckoutBusy]=useState(false),[checkoutTarget,setCheckoutTarget]=useState(null);
 const refresh=useCallback(async()=>{
  if(!client||!userId)return null;
  const [settings,membership,admin]=await Promise.all([
   client.from('ggc_membership_settings').select('enforcement_enabled,payments_enabled,clock_paused_at,clock_transition').eq('singleton',true).single(),
   client.from('ggc_memberships').select('user_id,tier,valid_until,complimentary,auto_renew,clock_paused_at').eq('user_id',userId).maybeSingle(),
   client.from('ggc_platform_admins').select('user_id').eq('user_id',userId).maybeSingle()
  ]);
  const failure=[settings,membership,admin].find(r=>r.error);
  if(failure)throw failure.error;
  const history=await client.from('ggc_membership_ledger').select('event_key,tier,source,paid_at,new_until,amount_pence,currency').eq('user_id',userId).order('paid_at',{ascending:false}).limit(30);if(history.error)throw history.error;
  return {userId,settings:settings.data,row:membership.data,admin:!!admin.data,history:history.data||[]};
 },[client,userId]);
 useEffect(()=>{let active=true;setSnapshot(null);setError('');setExpanded(false);setPanelOpen(false);
  if(!client||!userId)return;
  setBusy(true);refresh().then(data=>{if(active)setSnapshot(data)}).catch(()=>{if(active)setError('Membership information could not be loaded. Your existing golf access is unchanged.')}).finally(()=>{if(active)setBusy(false)});
  return()=>{active=false};
 },[refresh,client,userId]);
 async function reload(){setBusy(true);setError('');try{setSnapshot(await refresh())}catch{setError('Membership information could not be refreshed.')}finally{setBusy(false)}}
 useEffect(()=>{if(snapshot?.settings?.clock_paused_at)setRenewal('manual')},[snapshot?.settings?.clock_paused_at]);
 async function checkout(tier,action='checkout'){setCheckoutTarget(action==='portal'?'portal':tier);setCheckoutBusy(true);setError('');try{const result=await membershipAction(client,{action,tier,renewal});const target=new URL(result.url);if(target.protocol!=='https:'||!['checkout.stripe.com','billing.stripe.com'].includes(target.hostname))throw Error('Secure checkout returned an unexpected address.');window.location.assign(target.href)}catch(e){setError(e.message);setCheckoutBusy(false)}}
 if(!client||!userId)return null;
 const data=snapshot?.userId===userId?snapshot:null;
 const m=data?membershipStatus(data.row):null;
 const isAdmin=!!data?.admin;
 const heldDays=m?.paused?Math.ceil(m.remainingMs/86400000):0;
 const summary=isAdmin?'GGC Super Admin — full access':!m?(busy?'Loading membership…':'Membership unavailable'):m.paused?`${tierName(m.tier)} member — timer paused · ${heldDays} days held`:m.expired?`${tierName(m.previousTier)} membership expired ${shortDate(m.validUntil)} · Free member`:m.tier===1?'Free member':`${m.tier===3?'Pro member':'Organiser member'} — ${m.unlimited?'No expiry':'Valid to '+shortDate(m.validUntil)}`;
 return <section className={'card ggcMembership ggcMembershipAccordion'+(panelOpen?' isOpen':'')}><button type="button" className="ggcMembershipAccordionHead" aria-expanded={panelOpen} aria-controls="ggcMembershipDetails" onClick={()=>setPanelOpen(v=>!v)}><ShieldCheck size={24} className="ggcMembershipLeadIcon"/><span><strong>GGC Membership</strong><small>{summary}</small></span><strong aria-hidden="true" className="ggcMembershipChevron">›</strong></button>
 {panelOpen&&<div id="ggcMembershipDetails" className="ggcMembershipDetails"><div className="ggcMembershipHeading"><small>MEMBERSHIP DETAILS</small><button type="button" className="ggcMembershipRefresh" onClick={reload} disabled={busy} aria-label="Refresh membership"><RefreshCw size={18}/></button></div>
 {error&&<p role="alert" className="ggcMembershipNotice">{error}</p>}
 {!m?<p className="muted">{busy?'Loading membership…':'Membership status unavailable'}</p>:<>
 <div className="ggcMembershipCurrent"><div className="ggcMembershipHeading"><div><small>CURRENT MEMBERSHIP</small><h2>{isAdmin?'GGC Super Admin':tierName(m.tier)}</h2></div><span className={'ggcMembershipBadge '+(!isAdmin&&m.expired?'expired':'')}>{isAdmin?'Full access':m.expired?'Expired':m.active?'Active':'Free'}</span></div>
 {isAdmin?<><p><ShieldCheck size={16}/> Full platform access. No paid membership is required.</p><dl><div><dt>Access valid until</dt><dd>No expiry</dd></div><div><dt>Annual price</dt><dd>Included</dd></div></dl></>:<dl><div><dt>{m.paused?'Membership time held':m.expired?'Access expired':'Access valid until'}</dt><dd>{m.paused?heldDays+' days — timer paused':m.unlimited?'No expiry':m.validUntil?dateLabel(m.validUntil):'Free — no expiry'}</dd></div><div><dt>Annual price</dt><dd>{price(m.tier)}</dd></div><div><dt>Automatic renewal</dt><dd>{m.autoRenew?'Enabled':'Off'}</dd></div>{data.row?.complimentary&&<div><dt>Membership source</dt><dd>Complimentary</dd></div>}</dl>}
 {!isAdmin&&m.expired&&<p>Previous membership: {tierName(m.previousTier)}. Your groups, competitions, scorecards and results remain saved.</p>}
 {m.paused&&<p className="ggcMembershipNotice">Membership timer paused — {heldDays} days remaining. Your expiry date will move forward when timers resume. Automatic renewal charges are deferred too.</p>}
 {!data.settings.enforcement_enabled&&<p className="ggcMembershipNotice">Subscription restrictions are currently disabled. Membership time is held until restrictions start.</p>}
 <button type="button" className="secondary" onClick={()=>setExpanded(v=>!v)}>{expanded?'HIDE MEMBERSHIP OPTIONS':'MANAGE MEMBERSHIP'}</button></div>
 {expanded&&<div className="ggcMembershipPlans"><label>Annual renewal<select value={renewal} onChange={e=>setRenewal(e.target.value)} disabled={checkoutBusy}><option value="manual">Manual — pay for one year</option><option value="automatic" disabled={!!data.settings.clock_paused_at||!!data.settings.clock_transition}>Automatic — renew every year</option></select></label>{[1,2,3].map(tier=><article key={tier} className="ggcMembershipPlan"><div className="ggcMembershipHeading"><h3>{tierName(tier)}</h3><strong>{price(tier)}</strong></div>{features[tier].map(f=><p key={f}><CheckCircle2 size={15}/>{f}</p>)}{tier>1&&<button type="button" className="secondary" disabled={isAdmin||!!data.settings.clock_transition||!data.settings.payments_enabled||checkoutBusy||m.unlimited||(m.active&&m.tier!==tier)||m.autoRenew} onClick={()=>checkout(tier)}>{checkoutBusy&&checkoutTarget===tier?'OPENING SECURE CHECKOUT…':isAdmin?'INCLUDED WITH SUPER ADMIN':!data.settings.payments_enabled?'CHECKOUT NOT OPEN YET':m.active&&m.tier!==tier?'AVAILABLE AFTER CURRENT MEMBERSHIP':m.unlimited?'COMPLIMENTARY ACCESS':m.autoRenew?'AUTOMATIC RENEWAL ENABLED':tier===m.tier?'RENEW':'CHOOSE '+tierName(tier).toUpperCase()}</button>}{checkoutTarget===tier&&checkoutBusy&&<p role="status">Opening Stripe’s secure payment page…</p>}{checkoutTarget===tier&&error&&<p role="alert" className="ggcMembershipCheckoutError">{error}</p>}</article>)}<p className="ggcMembershipNotice">Manual payment adds one year to your remaining access. While timers are paused, that year is held for launch and automatic renewal is unavailable. Automatic renewal charges annually; when set up early it starts charging after your existing access ends. Cancelling renewal keeps access until expiry.</p>{(data.settings.payments_enabled||data.row?.auto_renew||data.history.length>0)&&<button type="button" className="secondary" disabled={checkoutBusy} onClick={()=>checkout(null,'portal')}>{checkoutBusy&&checkoutTarget==='portal'?'OPENING STRIPE BILLING…':'MANAGE STRIPE BILLING / CANCEL RENEWAL'}</button>}{checkoutTarget==='portal'&&error&&<p role="alert" className="ggcMembershipCheckoutError">{error}</p>}<details><summary>PAYMENT & RENEWAL HISTORY</summary>{data.history.length?data.history.map(row=><p key={row.event_key}>{dateLabel(row.paid_at)} · {row.source.replaceAll('_',' ')}{row.amount_pence!=null?' · £'+(row.amount_pence/100).toFixed(2):''} · Valid to {dateLabel(row.new_until)}</p>):<p>No payments or renewals recorded.</p>}</details></div>}

 {isAdmin&&<MembershipAdmin client={client} onChange={reload}/>}

 </>}</div>}</section>
}
