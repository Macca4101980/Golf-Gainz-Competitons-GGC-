export const MEMBERSHIP_TIERS=Object.freeze({1:{name:'Free',pence:0},2:{name:'Organiser',pence:599},3:{name:'Pro',pence:899}});
export function membershipStatus(row,now=Date.now()){
 const paidTier=[2,3].includes(row?.tier)?row.tier:1;
 const until=row?.valid_until?Date.parse(row.valid_until):NaN;
 const unlimited=paidTier>1&&row?.complimentary===true&&row?.valid_until==null;
 const pauseAt=Date.parse(row?.clock_paused_at),clockNow=Number.isFinite(pauseAt)?Math.min(now,pauseAt):now;
 const active=paidTier>1&&(unlimited||Number.isFinite(until)&&until>clockNow);
 const paused=active&&!unlimited&&Number.isFinite(pauseAt);
 return {tier:active?paidTier:1,previousTier:paidTier,active,expired:paidTier>1&&!active,validUntil:row?.valid_until??null,unlimited,autoRenew:active&&row?.auto_renew===true,paused,remainingMs:Number.isFinite(until)?Math.max(0,until-clockNow):0,projectedUntil:paused?new Date(until+Math.max(0,now-pauseAt)).toISOString():row?.valid_until??null};
}
export function mayCreateMembershipFeature({settings,row,platformAdmin=false,feature,now=Date.now()}){
 const required={group:2,standalone:2,linked:3,league:3,tour:3,knockout:3}[feature];
 if(!required)return false;
 if(platformAdmin)return true;
 if(settings?.enforcement_enabled===false)return true;
 if(settings?.enforcement_enabled!==true)return false;
 return membershipStatus(row,now).tier>=required;
}

export async function requireMembershipCreation(client,userId,feature){
 if(!client||!userId)throw new Error('Sign in to create a group or competition.');
 const [s,m,a]=await Promise.all([
 client.from('ggc_membership_settings').select('enforcement_enabled').eq('singleton',true).single(),
 client.from('ggc_memberships').select('tier,valid_until,complimentary,clock_paused_at').eq('user_id',userId).maybeSingle(),
 client.from('ggc_platform_admins').select('user_id').eq('user_id',userId).maybeSingle()]);
 if(s.error||m.error||a.error)throw new Error('Could not verify membership. Check your connection and try again.');
 if(!mayCreateMembershipFeature({settings:s.data,row:m.data,platformAdmin:!!a.data,feature}))throw new Error(['group','standalone'].includes(feature)?'Organiser membership is required. Visit My Golf to view membership options.':'Pro Organiser membership is required. Visit My Golf to view membership options.');
}

export async function membershipAction(client,body){
 const {data,error}=await client.functions.invoke('ggc-membership',{body});
 if(error){let message='Membership request failed. Please try again.';try{const result=await error.context.json();if(result?.error)message=result.error}catch{}throw new Error(message)}
 if(data?.error)throw new Error(data.error);
 return data;
}
