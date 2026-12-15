-- Service-only quotes and fulfilment; upgrades preserve expiry and frozen time.
alter table public.ggc_memberships add column entitlement_revision uuid not null default gen_random_uuid(), add column upgrade_lock uuid;
alter table public.ggc_billing_orders
 add column purpose text not null default 'purchase' check(purpose in ('purchase','upgrade')),
 add column entitlement_tier smallint check(entitlement_tier in(2,3)),
 add column upgrade_amount integer check(upgrade_amount>=0),
 add column upgrade_raw_amount integer check(upgrade_raw_amount>=0),
 add column upgrade_revision uuid,
 add column upgrade_quoted_at timestamptz,
 add column upgrade_renewal_order uuid references public.ggc_billing_orders(id);
alter table public.ggc_billing_orders drop constraint ggc_billing_orders_state_check;
alter table public.ggc_billing_orders add constraint ggc_billing_orders_state_check check(state in('pending','paid','expired','complete'));
alter table public.ggc_membership_ledger drop constraint ggc_membership_ledger_source_check;
alter table public.ggc_membership_ledger add constraint ggc_membership_ledger_source_check check(source in('manual_payment','subscription_payment','complimentary','upgrade'));

create function private.ggc_membership_revision() returns trigger language plpgsql set search_path='' as $$
begin
 if current_setting('ggc.clock_materialize',true)='resume' then return new; end if;
 if new.tier is distinct from old.tier or new.valid_until is distinct from old.valid_until or new.complimentary is distinct from old.complimentary then
  if old.upgrade_lock is not null and current_setting('ggc.upgrade_apply',true) is distinct from old.upgrade_lock::text then raise exception 'Membership upgrade is processing. Retry shortly.'; end if;
  new.entitlement_revision:=gen_random_uuid();
 end if;
 return new;
end $$;
revoke all on function private.ggc_membership_revision() from public,anon,authenticated;
create trigger ggc_membership_revision before update on public.ggc_memberships for each row execute function private.ggc_membership_revision();

-- 25p per remaining calendar month: exactly six months is exactly £1.50.
create function private.ggc_upgrade_pence(p_at timestamptz,p_until timestamptz) returns integer
language plpgsql immutable set search_path='' set timezone='UTC' as $$
declare months integer:=0; edge timestamptz; previous timestamptz; value numeric;
begin
 if p_at is null or p_until is null or p_until<=p_at then return 0; end if;
 while p_until-(months+1)*interval '1 month'>=p_at loop
  months:=months+1;if months>1200 then raise exception 'Membership credit needs review'; end if;
 end loop;
 edge:=p_until-months*interval '1 month';previous:=p_until-(months+1)*interval '1 month';
 value:=months+extract(epoch from(edge-p_at))/extract(epoch from(edge-previous));
 return round(value*25)::integer;
end $$;
revoke all on function private.ggc_upgrade_pence(timestamptz,timestamptz) from public,anon,authenticated;
grant execute on function private.ggc_upgrade_pence(timestamptz,timestamptz) to service_role;

create function public.ggc_quote_membership_upgrade(p_user uuid) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare m public.ggc_memberships%rowtype; o public.ggc_billing_orders%rowtype; raw integer; clock_at timestamptz;
begin
 perform 1 from public.ggc_membership_settings where singleton for share;
 if not(select payments_enabled from public.ggc_membership_settings where singleton) then raise exception 'Payments are switched off'; end if;
 if exists(select 1 from public.ggc_membership_settings where clock_transition is not null) then raise exception 'Membership switch in progress'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_user::text,0));
 select * into m from public.ggc_memberships where user_id=p_user for update;
 clock_at:=coalesce(m.clock_paused_at,now());
 if m.tier is distinct from 2::smallint or m.complimentary or m.valid_until is null or m.valid_until<=clock_at then raise exception 'An active paid Organiser membership is required'; end if;
 if m.upgrade_lock is not null then
  select * into o from public.ggc_billing_orders where id=m.upgrade_lock and user_id=p_user and purpose='upgrade';
  if o.id is null then raise exception 'Upgrade needs review'; end if;
  return jsonb_build_object('orderId',o.id,'amount',o.upgrade_amount,'rawAmount',o.upgrade_raw_amount,'currency','gbp','expiresAt',o.expires_at,'quotedAt',o.upgrade_quoted_at,'validUntil',m.valid_until,'paused',m.clock_paused_at is not null,'autoRenew',m.auto_renew,'processing',true);
 end if;
 update public.ggc_billing_orders set state='expired' where user_id=p_user and state='pending' and (expires_at<now() or (purpose='upgrade' and session_id is null and upgrade_quoted_at<now()-interval '15 minutes'));
 select * into o from public.ggc_billing_orders where user_id=p_user and state='pending';
 if found then
  if o.purpose<>'upgrade' or o.upgrade_revision is distinct from m.entitlement_revision then raise exception 'Finish the current checkout before requesting an upgrade'; end if;
 else
  raw:=private.ggc_upgrade_pence(clock_at,m.valid_until);
  insert into public.ggc_billing_orders(id,user_id,tier,renewal,expires_at,purpose,upgrade_amount,upgrade_raw_amount,upgrade_revision,upgrade_quoted_at)
   values(gen_random_uuid(),p_user,3,'manual',now()+interval '1 hour','upgrade',case when raw<30 then 0 else raw end,raw,m.entitlement_revision,now()) returning * into o;
 end if;
 return jsonb_build_object('orderId',o.id,'amount',o.upgrade_amount,'rawAmount',o.upgrade_raw_amount,'currency','gbp','expiresAt',o.expires_at,'quotedAt',o.upgrade_quoted_at,'validUntil',m.valid_until,'paused',m.clock_paused_at is not null,'autoRenew',m.auto_renew);
end $$;
revoke all on function public.ggc_quote_membership_upgrade(uuid) from public,anon,authenticated;
grant execute on function public.ggc_quote_membership_upgrade(uuid) to service_role;

create function public.ggc_begin_membership_upgrade(p_user uuid,p_order uuid) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare m public.ggc_memberships%rowtype; o public.ggc_billing_orders%rowtype;
begin
 perform 1 from public.ggc_membership_settings where singleton for share;
 perform pg_advisory_xact_lock(hashtextextended(p_user::text,0));
 select * into m from public.ggc_memberships where user_id=p_user for update;
 select * into o from public.ggc_billing_orders where id=p_order and user_id=p_user and purpose='upgrade' for update;
 if o.id is null then raise exception 'Unknown upgrade'; end if;
 if exists(select 1 from public.ggc_membership_ledger where event_key='upgrade:'||o.id::text) then return jsonb_build_object('done',true,'membership',to_jsonb(m),'order',to_jsonb(o)); end if;
 if m.tier is distinct from 2::smallint or m.complimentary or m.entitlement_revision is distinct from o.upgrade_revision or m.valid_until<=coalesce(m.clock_paused_at,now()) then raise exception 'Membership changed; upgrade needs review'; end if;
 if m.upgrade_lock is not null and m.upgrade_lock<>o.id then raise exception 'Another upgrade is processing'; end if;
 update public.ggc_memberships set upgrade_lock=o.id where user_id=p_user;
 return jsonb_build_object('done',false,'membership',to_jsonb(m),'order',to_jsonb(o));
end $$;
revoke all on function public.ggc_begin_membership_upgrade(uuid,uuid) from public,anon,authenticated;
grant execute on function public.ggc_begin_membership_upgrade(uuid,uuid) to service_role;

create function public.ggc_finish_membership_upgrade(p_user uuid,p_order uuid,p_session text,p_amount integer,p_currency text,p_paid_at timestamptz,p_renewal_order uuid default null) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare m public.ggc_memberships%rowtype; o public.ggc_billing_orders%rowtype; prior public.ggc_membership_ledger%rowtype;
begin
 perform 1 from public.ggc_membership_settings where singleton for share;
 perform pg_advisory_xact_lock(hashtextextended(p_user::text,0));
 select * into m from public.ggc_memberships where user_id=p_user for update;
 select * into o from public.ggc_billing_orders where id=p_order and user_id=p_user and purpose='upgrade' for update;
 if o.id is null or p_amount is distinct from o.upgrade_amount or p_currency is distinct from 'gbp' or p_paid_at is null or (p_amount>0 and p_session is distinct from o.session_id) or (p_amount=0 and p_session is not null) then raise exception 'Unexpected upgrade payment'; end if;
 select * into prior from public.ggc_membership_ledger where event_key='upgrade:'||o.id::text;
 if found then return to_jsonb(m); end if;
 if m.upgrade_lock is distinct from o.id or m.entitlement_revision is distinct from o.upgrade_revision or m.tier<>2 then raise exception 'Upgrade was not prepared'; end if;
 if p_renewal_order is not null then
  if not exists(select 1 from public.ggc_billing_orders where id=p_renewal_order and user_id=p_user and purpose='purchase' and renewal='automatic') then raise exception 'Unknown automatic renewal'; end if;
  update public.ggc_billing_orders set entitlement_tier=3 where id=p_renewal_order;
 end if;
 perform set_config('ggc.upgrade_apply',o.id::text,true);
 update public.ggc_memberships set tier=3,upgrade_lock=null,updated_at=now() where user_id=p_user returning * into m;
 perform set_config('ggc.upgrade_apply','',true);
 insert into public.ggc_membership_ledger(event_key,user_id,tier,source,paid_at,previous_until,new_until,amount_pence,currency)
  values('upgrade:'||o.id::text,p_user,3,'upgrade',p_paid_at,m.valid_until,m.valid_until,p_amount,'gbp');
 update public.ggc_billing_orders set state='paid',upgrade_renewal_order=p_renewal_order where id=o.id;
 return to_jsonb(m);
end $$;
revoke all on function public.ggc_finish_membership_upgrade(uuid,uuid,text,integer,text,timestamptz,uuid) from public,anon,authenticated;
grant execute on function public.ggc_finish_membership_upgrade(uuid,uuid,text,integer,text,timestamptz,uuid) to service_role;

-- Future automatic invoices use the upgraded tier; historical purchase tier remains intact.
create or replace function public.ggc_fulfil_membership(p_user uuid,p_tier smallint,p_payment text,p_paid_at timestamptz,p_source text,p_amount integer,p_currency text,p_order uuid)
returns timestamptz language plpgsql security invoker set search_path='' as $$
declare expiry timestamptz; prior public.ggc_membership_ledger%rowtype;
begin
 select * into prior from public.ggc_membership_ledger where event_key=p_payment;
 if found then
  if prior.user_id<>p_user or prior.tier<>p_tier or prior.source<>p_source or prior.amount_pence is distinct from p_amount or prior.currency is distinct from p_currency then raise exception 'Membership event mismatch'; end if;
  return prior.new_until;
 end if;
 if p_amount is null or p_amount<>(case when p_tier=2 then 599 when p_tier=3 then 899 else -1 end) or p_currency is distinct from 'gbp' then raise exception 'Unexpected membership payment'; end if;
 if not exists(select 1 from public.ggc_billing_orders where id=p_order and user_id=p_user and purpose='purchase'
  and ((p_source='manual_payment' and renewal='manual' and tier=p_tier) or (p_source='subscription_payment' and renewal='automatic' and coalesce(entitlement_tier,tier)=p_tier))) then raise exception 'Unknown checkout'; end if;
 select public.ggc_extend_membership(p_user,p_tier,p_payment,p_paid_at,p_source) into expiry;
 update public.ggc_membership_ledger set amount_pence=p_amount,currency=p_currency where event_key=p_payment;
 update public.ggc_billing_orders set state='paid' where id=p_order;
 return expiry;
end $$;
