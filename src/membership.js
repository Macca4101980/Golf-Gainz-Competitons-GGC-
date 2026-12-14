export const MEMBERSHIP_TIERS=Object.freeze({1:{name:'Golfer',pence:0},2:{name:'Organiser',pence:599},3:{name:'Pro Organiser',pence:899}});
export function membershipStatus(row,now=Date.now()){
 const paidTier=[2,3].includes(row?.tier)?row.tier:1;
 const until=row?.valid_until?Date.parse(row.valid_until):NaN;
 const unlimited=paidTier>1&&row?.complimentary===true&&row?.valid_until==null;
 const active=paidTier>1&&(unlimited||Number.isFinite(until)&&until>now);
 return {tier:active?paidTier:1,previousTier:paidTier,active,expired:paidTier>1&&!active,validUntil:row?.valid_until??null,unlimited,autoRenew:active&&row?.auto_renew===true};
}
export function mayCreateMembershipFeature({settings,row,platformAdmin=false,feature,now=Date.now()}){
 const required={group:2,standalone:2,linked:3,league:3,tour:3,knockout:3}[feature];
 if(!required)return false;
 if(platformAdmin)return true;
 if(settings?.enforcement_enabled===false)return true;
 if(settings?.enforcement_enabled!==true)return false;
 return membershipStatus(row,now).tier>=required;
}
