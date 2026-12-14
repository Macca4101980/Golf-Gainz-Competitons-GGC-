import React,{useCallback,useEffect,useState} from 'react';
import {ShieldCheck,RefreshCw,ChevronDown,CheckCircle2} from 'lucide-react';
import {MEMBERSHIP_TIERS,membershipStatus} from './membership.js';

const dateLabel=value=>value&&Number.isFinite(Date.parse(value))?new Intl.DateTimeFormat('en-GB',{dateStyle:'long',timeZone:'Europe/London'}).format(new Date(value)):'—';
const shortDate=value=>value&&Number.isFinite(Date.parse(value))?new Intl.DateTimeFormat('en-GB',{day:'2-digit',month:'2-digit',year:'numeric',timeZone:'Europe/London'}).format(new Date(value)):'—';
const price=tier=>tier===1?'Free':'£'+(MEMBERSHIP_TIERS[tier].pence/100).toFixed(2)+' / year';
const tierName=tier=>MEMBERSHIP_TIERS[tier]?.name||'Golfer';
const features={1:['Join groups and competitions','Enter scores, see results and personal winnings','Manage existing competitions if appointed group admin'],2:['Everything in Golfer','Create groups and standalone competitions','Manage draws, handicaps and prize money'],3:['Everything in Organiser','Create leagues, Order of Merit and linked competitions','Create multi-round tours and knockout series']};

export default function MembershipPanel({client,userId}){
 const [snapshot,setSnapshot]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[expanded,setExpanded]=useState(false),[panelOpen,setPanelOpen]=useState(false);
 const refresh=useCallback(async()=>{
  if(!client||!userId)return null;
  const [settings,membership,admin]=await Promise.all([
   client.from('ggc_membership_settings').select('enforcement_enabled,payments_enabled').eq('singleton',true).single(),
   client.from('ggc_memberships').select('user_id,tier,valid_until,complimentary,auto_renew').eq('user_id',userId).maybeSingle(),
   client.from('ggc_platform_admins').select('user_id').eq('user_id',userId).maybeSingle()
  ]);
  const failure=[settings,membership,admin].find(r=>r.error);
  if(failure)throw failure.error;
  let members=[];
  if(admin.data){const r=await client.from('ggc_memberships').select('user_id,tier,valid_until,complimentary,auto_renew').order('valid_until',{ascending:true}).limit(100);if(r.error)throw r.error;members=r.data||[]}
  return {userId,settings:settings.data,row:membership.data,admin:!!admin.data,members};
 },[client,userId]);
 useEffect(()=>{let active=true;setSnapshot(null);setError('');setExpanded(false);setPanelOpen(false);
  if(!client||!userId)return;
  setBusy(true);refresh().then(data=>{if(active)setSnapshot(data)}).catch(()=>{if(active)setError('Membership information could not be loaded. Your existing golf access is unchanged.')}).finally(()=>{if(active)setBusy(false)});
  return()=>{active=false};
 },[refresh,client,userId]);
 async function reload(){setBusy(true);setError('');try{setSnapshot(await refresh())}catch{setError('Membership information could not be refreshed.')}finally{setBusy(false)}}
 if(!client||!userId)return null;
 const data=snapshot?.userId===userId?snapshot:null;
 const m=data?membershipStatus(data.row):null;
 const isAdmin=!!data?.admin;
 const summary=!m?(busy?'Loading membership…':'Membership unavailable'):m.expired?`${tierName(m.previousTier)} membership expired ${shortDate(m.validUntil)} · Free member`:m.tier===1?'Free member':`${m.tier===3?'Pro member':'Organiser member'} — ${m.unlimited?'No expiry':'Valid to '+shortDate(m.validUntil)}`;
 return <section className={'card ggcMembership ggcMembershipAccordion'+(panelOpen?' isOpen':'')}><button type="button" className="ggcMembershipAccordionHead" aria-expanded={panelOpen} aria-controls="ggcMembershipDetails" onClick={()=>setPanelOpen(v=>!v)}><ShieldCheck size={24} className="ggcMembershipLeadIcon"/><span><strong>GGC Membership</strong><small>{summary}</small></span><ChevronDown size={22} className="ggcMembershipChevron"/></button>
 {panelOpen&&<div id="ggcMembershipDetails" className="ggcMembershipDetails"><div className="ggcMembershipHeading"><small>MEMBERSHIP DETAILS</small><button type="button" className="ggcMembershipRefresh" onClick={reload} disabled={busy} aria-label="Refresh membership"><RefreshCw size={18}/></button></div>
 {error&&<p role="alert" className="ggcMembershipNotice">{error}</p>}
 {!m?<p className="muted">{busy?'Loading membership…':'Membership status unavailable'}</p>:<>
 <div className="ggcMembershipCurrent"><div className="ggcMembershipHeading"><div><small>CURRENT MEMBERSHIP</small><h2>{tierName(m.tier)}</h2></div><span className={'ggcMembershipBadge '+(m.expired?'expired':'')}>{m.expired?'Expired':m.active?'Active':'Free'}</span></div>
 {isAdmin&&<p><ShieldCheck size={16}/> Platform administrator</p>}
 <dl><div><dt>{m.expired?'Access expired':'Access valid until'}</dt><dd>{m.unlimited?'No expiry':m.validUntil?dateLabel(m.validUntil):'Free — no expiry'}</dd></div><div><dt>Annual price</dt><dd>{price(m.tier)}</dd></div><div><dt>Automatic renewal</dt><dd>{m.autoRenew?'Enabled':'Off'}</dd></div>{data.row?.complimentary&&<div><dt>Membership source</dt><dd>Complimentary</dd></div>}</dl>
 {m.expired&&<p>Previous membership: {tierName(m.previousTier)}. Your groups, competitions, scorecards and results remain saved.</p>}
 {!data.settings.enforcement_enabled&&<p className="ggcMembershipNotice">Subscription restrictions are currently disabled.</p>}
 <button type="button" className="secondary" onClick={()=>setExpanded(v=>!v)}>{expanded?'HIDE MEMBERSHIP OPTIONS':'MANAGE MEMBERSHIP'}</button></div>
 {expanded&&<div className="ggcMembershipPlans">{[1,2,3].map(tier=><article key={tier} className="ggcMembershipPlan"><div className="ggcMembershipHeading"><h3>{tierName(tier)}</h3><strong>{price(tier)}</strong></div>{features[tier].map(f=><p key={f}><CheckCircle2 size={15}/>{f}</p>)}{tier>1&&<button type="button" className="secondary" disabled>{tier===m.tier?'RENEW':'UPGRADE'} — NOT AVAILABLE YET</button>}</article>)}<p className="ggcMembershipNotice">Manual or automatic annual renewal will be available when secure checkout is ready. Renewing early preserves remaining access time.</p></div>}
 {isAdmin&&<details className="ggcMembershipAdmin"><summary><ShieldCheck size={18}/> GGC SUPER ADMIN</summary><p>Membership controls are restricted to verified platform administrators.</p><div className="ggcMembershipSwitch"><span>Subscription enforcement<small>Locked off until feature permission tests pass</small></span><span role="switch" aria-label="Subscription enforcement" aria-checked={!!data.settings.enforcement_enabled} aria-disabled="true" className="ggcMembershipToggle">{data.settings.enforcement_enabled?'ON':'OFF'}</span></div><div className="ggcMembershipSwitch"><span>Real payments<small>Locked off until checkout and webhook tests pass</small></span><span role="switch" aria-label="Real payments" aria-checked={!!data.settings.payments_enabled} aria-disabled="true" className="ggcMembershipToggle">{data.settings.payments_enabled?'ON':'OFF'}</span></div><h4>Membership records ({data.members.length}{data.members.length===100?'+':''})</h4>{data.members.length===0?<p>No paid or complimentary memberships yet.</p>:data.members.map(row=>{const status=membershipStatus(row);return <div className="ggcMembershipMember" key={row.user_id}><span><b>{tierName(status.previousTier)}</b><small>{row.user_id}</small></span><span>{status.expired?'Expired':status.unlimited?'Unlimited':dateLabel(status.validUntil)}</span></div>})}<p className="ggcMembershipNotice">Complimentary grants, account search and support requests will be enabled after their protected server actions are implemented.</p></details>}
 </>}</div>}</section>
}
