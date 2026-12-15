-- Isolated project only. Run in one transaction: all test membership changes roll back.
begin;
select set_config('request.jwt.claims','{}',true);
update public.ggc_billing_orders set state='expired' where state='pending';
do $qa$
declare a uuid:=(select user_id from public.ggc_platform_admins limit 1);
 u uuid:='ab6ef69a-5804-47ae-9b86-38f8ef7a62ac';
 v uuid:='542f8974-21f2-4831-84e6-3a7b995c182b';
 r jsonb; req uuid; expiry timestamptz; before_expiry timestamptz; paused_at timestamptz; rejected boolean;
begin
 assert not (select enforcement_enabled from public.ggc_membership_settings where singleton),'Start with the isolated clock paused';
 assert not exists(select 1 from public.ggc_billing_accounts where subscription_id is not null and coalesce(subscription_status,'unknown') not in ('canceled','incomplete_expired')),'Use isolated fixtures without active Stripe subscriptions';
 delete from public.ggc_memberships where user_id in(u,v);
 expiry:=public.ggc_extend_membership(u,2::smallint,'qa-clock:first',now(),'manual_payment');
 assert expiry=now()+interval '1 year','First purchase must hold one full year';
 assert (select clock_paused_at=now() from public.ggc_memberships where user_id=u),'Purchase timer not paused';
 -- Simulate a month passing without reducing the credited year.
 update public.ggc_memberships set valid_until=valid_until-interval '30 days' where user_id=u;
 update public.ggc_memberships set clock_paused_at=now()-interval '30 days' where user_id=u;
 select valid_until into before_expiry from public.ggc_memberships where user_id=u;
 expiry:=public.ggc_extend_membership(u,2::smallint,'qa-clock:early-renew',now(),'manual_payment');
 assert expiry=before_expiry+interval '30 days'+interval '1 year','Early renewal lost frozen credit';
 assert public.ggc_extend_membership(u,2::smallint,'qa-clock:early-renew',now(),'manual_payment')=expiry,'Duplicate payment was applied twice';
 r:=public.ggc_admin_membership(a,v,3::smallint,now()+interval '90 days',false,'Paused complimentary fixture',gen_random_uuid());
 assert (r->>'clock_paused_at')::timestamptz=now(),'Complimentary timer not paused';
 update public.ggc_memberships set clock_paused_at=now()-interval '15 days' where user_id in(u,v);
 select valid_until into before_expiry from public.ggc_memberships where user_id=u;
 req:=gen_random_uuid();r:=public.ggc_begin_membership_clock(a,true,req);r:=public.ggc_finish_membership_clock(a,req);
 assert (r->>'done')::boolean,'Resume did not finish';
 assert (select valid_until=before_expiry+interval '15 days' and clock_paused_at is null from public.ggc_memberships where user_id=u),'Paid expiry was not carried forward';
 assert (select valid_until=now()+interval '105 days' and clock_paused_at is null from public.ggc_memberships where user_id=v),'Complimentary expiry was not carried forward';
 expiry:=(select valid_until from public.ggc_memberships where user_id=u);
 perform public.ggc_finish_membership_clock(a,req);
 assert (select valid_until=expiry from public.ggc_memberships where user_id=u),'Resume replay extended time twice';
 req:=gen_random_uuid();perform public.ggc_begin_membership_clock(a,false,req);r:=public.ggc_finish_membership_clock(a,req);
 assert (r->>'done')::boolean and not (r->'settings'->>'enforcement_enabled')::boolean,'Second pause failed';
 assert (select valid_until=expiry and clock_paused_at=now() from public.ggc_memberships where user_id=u),'Pause changed remaining credit';
 perform public.ggc_set_membership_payments(a,true);
 assert (select not enforcement_enabled and clock_paused_at is not null and payments_enabled from public.ggc_membership_settings where singleton),'Payment switch changed clock or restrictions';
 rejected:=false;begin perform public.ggc_reserve_checkout(u,2::smallint,'automatic');exception when others then rejected:=sqlerrm like 'Automatic renewal is available%';end;
 assert rejected,'Paused automatic checkout was accepted';
 perform public.ggc_reserve_checkout(u,2::smallint,'manual');
 update public.ggc_billing_orders set state='expired' where user_id=u and state='pending';
 -- Already expired and unlimited grants must not acquire extra time.
 update public.ggc_memberships set valid_until=now()-interval '1 day',clock_paused_at=null where user_id=u;
 perform public.ggc_admin_membership(a,v,3::smallint,null,true,'Unlimited complimentary fixture',gen_random_uuid());
 req:=gen_random_uuid();perform public.ggc_begin_membership_clock(a,true,req);r:=public.ggc_finish_membership_clock(a,req);
 assert (select valid_until=now()-interval '1 day' and clock_paused_at is null from public.ggc_memberships where user_id=u),'Expired membership revived';
 assert (select valid_until is null and clock_paused_at is null from public.ggc_memberships where user_id=v),'Unlimited grant acquired an expiry';
 assert not has_table_privilege('authenticated','public.ggc_membership_settings','UPDATE'),'Client may bypass master synchronization';
 assert not has_function_privilege('authenticated','public.ggc_finish_membership_clock(uuid,uuid)','EXECUTE'),'Client may finalize a forged clock operation';
 rejected:=false;begin perform public.ggc_begin_membership_clock(u,false,gen_random_uuid());exception when others then rejected:=sqlerrm='Platform administrator required';end;
 assert rejected,'Non-admin changed the master clock';
end $qa$;
rollback;
select 'PASS: frozen purchases, early renewal, duplicate payment, paid and complimentary carry-forward, repeated switches, expiry/unlimited protection, paused automatic-checkout block, independent payment switch and client permissions; fixtures rolled back' as result;
