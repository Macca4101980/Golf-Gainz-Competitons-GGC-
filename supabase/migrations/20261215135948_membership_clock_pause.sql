-- Membership time and Stripe collection move together through a recoverable switch operation.
-- No golf records, permissions, scorecards or course snapshots are changed.
alter table public.ggc_membership_settings add column clock_paused_at timestamptz,
 add column clock_transition text check(clock_transition in ('pause','resume')),
 add column clock_request uuid;
alter table public.ggc_memberships add column clock_paused_at timestamptz;
alter table public.ggc_billing_accounts add column clock_sync_request uuid,
 add column clock_synced_subscription text, add column clock_resume_at timestamptz,
 add column clock_collection_paused boolean not null default false;
create table public.ggc_membership_switch_audit (
 id uuid primary key, actor_id uuid not null references auth.users(id),
 enforcement_enabled boolean not null, started_at timestamptz not null default now(),
 completed_at timestamptz
);
alter table public.ggc_membership_switch_audit enable row level security;
revoke all on public.ggc_membership_switch_audit from public,anon,authenticated;
grant select,insert,update on public.ggc_membership_switch_audit to service_role;
-- Settings writes must use the verified Super Admin service, not direct client updates.
revoke update on public.ggc_membership_settings from authenticated;
update public.ggc_membership_settings set clock_paused_at=now() where not enforcement_enabled;
update public.ggc_memberships set clock_paused_at=now()
 where valid_until>now() and exists(select 1 from public.ggc_membership_settings where clock_paused_at is not null);

create function private.ggc_membership_clock_write() returns trigger
language plpgsql set search_path='' as $$
begin
 if current_setting('ggc.clock_materialize',true)='resume' then return new; end if;
 if exists(select 1 from public.ggc_membership_settings where clock_paused_at is not null) and new.valid_until is not null then
  if tg_op='INSERT' then
   new.clock_paused_at:=case when new.valid_until>now() then now() else null end;
  elsif new.valid_until is distinct from old.valid_until then
   new.clock_paused_at:=case when new.valid_until>now() then now() else null end;
  elsif new.valid_until>coalesce(old.clock_paused_at,now()) then
   new.clock_paused_at:=coalesce(new.clock_paused_at,old.clock_paused_at,now());
  end if;
 else new.clock_paused_at:=null;
 end if;
 return new;
end $$;
revoke all on function private.ggc_membership_clock_write() from public,anon,authenticated;
create trigger ggc_membership_clock_write before insert or update on public.ggc_memberships
 for each row execute function private.ggc_membership_clock_write();

create function public.ggc_begin_membership_clock(p_actor uuid,p_enabled boolean,p_request uuid)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare s public.ggc_membership_settings%rowtype; prior public.ggc_membership_switch_audit%rowtype;
begin
 if p_enabled is null or p_request is null or not exists(select 1 from public.ggc_platform_admins where user_id=p_actor) then raise exception 'Platform administrator required'; end if;
 select * into s from public.ggc_membership_settings where singleton for update;
 select * into prior from public.ggc_membership_switch_audit where id=p_request;
 if found then
  if prior.enforcement_enabled<>p_enabled then raise exception 'Switch request mismatch'; end if;
  return jsonb_build_object('settings',to_jsonb(s),'done',prior.completed_at is not null,'started_at',prior.started_at);
 end if;
 if s.clock_transition is not null then
  if (s.clock_transition='resume')<>p_enabled then raise exception 'Complete the current switch first'; end if;
  return jsonb_build_object('settings',to_jsonb(s),'done',false,'started_at',(select started_at from public.ggc_membership_switch_audit where id=s.clock_request));
 end if;
 if s.enforcement_enabled=p_enabled then return jsonb_build_object('settings',to_jsonb(s),'done',true); end if;
 insert into public.ggc_membership_switch_audit(id,actor_id,enforcement_enabled) values(p_request,p_actor,p_enabled) returning * into prior;
 update public.ggc_membership_settings set clock_transition=case when p_enabled then 'resume' else 'pause' end,
  clock_request=p_request,clock_paused_at=coalesce(clock_paused_at,prior.started_at),updated_at=now() where singleton returning * into s;
 if not p_enabled then
  update public.ggc_memberships set clock_paused_at=prior.started_at where valid_until>prior.started_at and clock_paused_at is null;
 end if;
 return jsonb_build_object('settings',to_jsonb(s),'done',false,'started_at',prior.started_at);
end $$;
revoke all on function public.ggc_begin_membership_clock(uuid,boolean,uuid) from public,anon,authenticated;
grant execute on function public.ggc_begin_membership_clock(uuid,boolean,uuid) to service_role;

create function public.ggc_membership_clock_work(p_request uuid)
returns table(user_id uuid,customer_id text,subscription_id text,subscription_status text,clock_collection_paused boolean,resume_at timestamptz)
language sql stable security invoker set search_path='' as $$
 select a.user_id,a.customer_id,a.subscription_id,a.subscription_status,a.clock_collection_paused,
  case when s.clock_transition='resume' then m.valid_until+greatest(op.started_at-coalesce(m.clock_paused_at,op.started_at),interval '0') else null end
 from public.ggc_membership_settings s
 join public.ggc_membership_switch_audit op on op.id=s.clock_request
 join public.ggc_billing_accounts a on a.subscription_id is not null
 left join public.ggc_memberships m on m.user_id=a.user_id
 where s.clock_request=p_request and s.clock_transition is not null
 and (coalesce(a.subscription_status,'unknown') not in ('canceled','incomplete_expired') or a.clock_collection_paused)
 and (a.clock_sync_request is distinct from p_request or a.clock_synced_subscription is distinct from a.subscription_id
  or (s.clock_transition='resume' and a.clock_resume_at is distinct from m.valid_until+greatest(op.started_at-coalesce(m.clock_paused_at,op.started_at),interval '0')))
 order by a.user_id limit 20;
$$;
revoke all on function public.ggc_membership_clock_work(uuid) from public,anon,authenticated;
grant execute on function public.ggc_membership_clock_work(uuid) to service_role;

create function public.ggc_finish_membership_clock(p_actor uuid,p_request uuid)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare s public.ggc_membership_settings%rowtype; op public.ggc_membership_switch_audit%rowtype;
begin
 if not exists(select 1 from public.ggc_platform_admins where user_id=p_actor) then raise exception 'Platform administrator required'; end if;
 select * into s from public.ggc_membership_settings where singleton for update;
 select * into op from public.ggc_membership_switch_audit where id=p_request;
 if op.id is null then raise exception 'Unknown clock request'; end if;
 if op.completed_at is not null then return jsonb_build_object('settings',to_jsonb(s),'done',true); end if;
 if s.clock_request is distinct from p_request then raise exception 'Switch request mismatch'; end if;
 if exists(select 1 from public.ggc_membership_clock_work(p_request))
  or exists(select 1 from public.ggc_billing_orders where state='pending') then return jsonb_build_object('settings',to_jsonb(s),'done',false); end if;
 if op.enforcement_enabled then
  perform set_config('ggc.clock_materialize','resume',true);
  update public.ggc_memberships set valid_until=valid_until+greatest(op.started_at-clock_paused_at,interval '0'),clock_paused_at=null,updated_at=now() where clock_paused_at is not null;
  perform set_config('ggc.clock_materialize','',true);
 end if;
 perform set_config('ggc.clock_switch',p_request::text,true);
 update public.ggc_membership_settings set enforcement_enabled=op.enforcement_enabled,
  clock_paused_at=case when op.enforcement_enabled then null else clock_paused_at end,
  clock_transition=null,clock_request=null,updated_at=now() where singleton returning * into s;
 update public.ggc_membership_switch_audit set completed_at=now() where id=p_request;
 return jsonb_build_object('settings',to_jsonb(s),'done',true);
end $$;
revoke all on function public.ggc_finish_membership_clock(uuid,uuid) from public,anon,authenticated;
grant execute on function public.ggc_finish_membership_clock(uuid,uuid) to service_role;

create function private.ggc_guard_clock_switch() returns trigger language plpgsql set search_path='' as $$
begin
 if new.enforcement_enabled is distinct from old.enforcement_enabled and
  (old.clock_request is null or current_setting('ggc.clock_switch',true) is distinct from old.clock_request::text) then
  raise exception 'Use the GGC master switch so membership time and Stripe renewal dates stay in sync';
 end if;
 return new;
end $$;
revoke all on function private.ggc_guard_clock_switch() from public,anon,authenticated;
create trigger ggc_guard_clock_switch before update on public.ggc_membership_settings for each row execute function private.ggc_guard_clock_switch();

create function public.ggc_set_membership_payments(p_actor uuid,p_enabled boolean)
returns public.ggc_membership_settings language plpgsql security invoker set search_path='' as $$
declare s public.ggc_membership_settings%rowtype;
begin
 if p_enabled is null or not exists(select 1 from public.ggc_platform_admins where user_id=p_actor) then raise exception 'Platform administrator required'; end if;
 update public.ggc_membership_settings set payments_enabled=p_enabled,updated_at=now() where singleton returning * into s;
 return s;
end $$;
revoke all on function public.ggc_set_membership_payments(uuid,boolean) from public,anon,authenticated;
grant execute on function public.ggc_set_membership_payments(uuid,boolean) to service_role;

create function public.ggc_membership_clock_metrics() returns jsonb
language sql stable security invoker set search_path='' as $$
 select jsonb_build_object(
  'active',(select count(*) from public.ggc_memberships where valid_until>coalesce(clock_paused_at,now()) or (complimentary and valid_until is null)),
  'expiring',(select count(*) from public.ggc_memberships where clock_paused_at is null and valid_until>now() and valid_until<=now()+interval '30 days'),
  'expired',(select count(*) from public.ggc_memberships where valid_until<=coalesce(clock_paused_at,now())),
  'autoRenew',(select count(*) from public.ggc_memberships where auto_renew and valid_until>coalesce(clock_paused_at,now())),
  'openTickets',(select count(*) from public.ggc_support_tickets where status<>'resolved'));
$$;
revoke all on function public.ggc_membership_clock_metrics() from public,anon,authenticated;
grant execute on function public.ggc_membership_clock_metrics() to service_role;

CREATE OR REPLACE FUNCTION public.ggc_admin_membership(p_actor uuid, p_user uuid, p_tier smallint, p_until timestamp with time zone, p_unlimited boolean, p_reason text, p_request uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare old_row public.ggc_memberships%rowtype; new_row public.ggc_memberships%rowtype; previous public.ggc_membership_audit%rowtype;
begin
 perform 1 from public.ggc_membership_settings where singleton for share;
 if not exists(select 1 from public.ggc_platform_admins where user_id=p_actor) then raise exception using errcode='42501',message='Platform administrator required'; end if;
 if p_request is null or p_tier is null or p_tier not in (2,3) or p_unlimited is null or length(trim(p_reason)) not between 3 and 1000 or (not p_unlimited and (p_until is null or p_until<=now())) or (p_unlimited and p_until is not null) then raise exception 'Invalid complimentary membership'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user::text,0));
 select * into previous from public.ggc_membership_audit where id=p_request;
 if found then
  if previous.actor_id<>p_actor or previous.user_id<>p_user or previous.action<>'complimentary_grant' or (previous.after_state->>'tier')::smallint<>p_tier or (previous.after_state->>'valid_until')::timestamptz is distinct from p_until or previous.reason<>trim(p_reason) then raise exception 'Request mismatch'; end if;
  return previous.after_state;
 end if;
 select * into old_row from public.ggc_memberships where user_id=p_user for update;
 if old_row.clock_paused_at is not null then old_row.valid_until:=old_row.valid_until+greatest(now()-old_row.clock_paused_at,interval '0'); end if;
 if old_row.auto_renew then raise exception 'Cancel automatic renewal in Stripe before replacing membership'; end if;
 if old_row.complimentary and old_row.valid_until is null and old_row.user_id is not null and (not p_unlimited or old_row.tier>p_tier) then raise exception 'A complimentary grant cannot shorten unlimited access'; end if;
 if old_row.valid_until>now() and (old_row.tier>p_tier or (not p_unlimited and old_row.valid_until>p_until)) then raise exception 'A complimentary grant cannot shorten existing paid access'; end if;
 insert into public.ggc_memberships(user_id,tier,valid_until,complimentary,auto_renew)
 values(p_user,p_tier,p_until,true,false) on conflict(user_id) do update set tier=excluded.tier,valid_until=excluded.valid_until,complimentary=true,updated_at=now() returning * into new_row;
 insert into public.ggc_membership_audit(id,actor_id,user_id,action,reason,before_state,after_state) values(p_request,p_actor,p_user,'complimentary_grant',trim(p_reason),to_jsonb(old_row),to_jsonb(new_row));
 return to_jsonb(new_row);
end $function$;

CREATE OR REPLACE FUNCTION public.ggc_extend_membership(p_user uuid, p_tier smallint, p_event text, p_paid_at timestamp with time zone, p_source text)
 RETURNS timestamp with time zone
 LANGUAGE plpgsql
 SET search_path TO ''
 SET "TimeZone" TO 'UTC'
AS $function$
declare old_row public.ggc_memberships%rowtype; prior public.ggc_membership_ledger%rowtype; expiry timestamptz;
begin
 perform 1 from public.ggc_membership_settings where singleton for share;
 if p_user is null or p_tier is null or p_tier not in (2,3) or p_event is null or length(trim(p_event))=0 or p_paid_at is null or p_source is null or p_source not in ('manual_payment','subscription_payment','complimentary') then raise exception 'Invalid membership renewal'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user::text,0));
 select * into prior from public.ggc_membership_ledger where event_key=p_event;
 if found then
   if prior.user_id<>p_user or prior.tier<>p_tier or prior.source<>p_source then raise exception 'Membership event mismatch'; end if;
   return prior.new_until;
 end if;
 select * into old_row from public.ggc_memberships where user_id=p_user for update;
 if old_row.clock_paused_at is not null then old_row.valid_until:=old_row.valid_until+greatest(now()-old_row.clock_paused_at,interval '0'); end if;
 if found and old_row.complimentary and old_row.valid_until is null then raise exception 'Unlimited complimentary membership requires separate review'; end if;
 if found and old_row.valid_until>p_paid_at and old_row.tier<>p_tier then raise exception 'Active tier change requires a separate upgrade or downgrade flow'; end if;
 expiry:=greatest(coalesce(old_row.valid_until,p_paid_at),p_paid_at,case when exists(select 1 from public.ggc_membership_settings where clock_paused_at is not null) then now() else p_paid_at end)+interval '1 year';
 insert into public.ggc_memberships(user_id,tier,valid_until,complimentary,auto_renew) values(p_user,p_tier,expiry,p_source='complimentary',false)
 on conflict(user_id) do update set tier=excluded.tier,valid_until=excluded.valid_until,complimentary=excluded.complimentary,updated_at=now();
 insert into public.ggc_membership_ledger(event_key,user_id,tier,source,paid_at,previous_until,new_until) values(p_event,p_user,p_tier,p_source,p_paid_at,old_row.valid_until,expiry);
 return expiry;
end $function$;

CREATE OR REPLACE FUNCTION public.ggc_reserve_checkout(p_user uuid, p_tier smallint, p_renewal text)
 RETURNS ggc_billing_orders
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare result public.ggc_billing_orders%rowtype; member public.ggc_memberships%rowtype;
begin
 perform 1 from public.ggc_membership_settings where singleton for share;
 if not (select payments_enabled from public.ggc_membership_settings where singleton) then raise exception 'Payments are switched off'; end if;
 if exists(select 1 from public.ggc_membership_settings where clock_transition is not null) then raise exception 'Membership switch in progress. Try again shortly.'; end if;
 if p_renewal='automatic' and exists(select 1 from public.ggc_membership_settings where clock_paused_at is not null or not enforcement_enabled) then raise exception 'Automatic renewal is available when membership timers are running. Choose manual payment to hold a year for launch.'; end if;
 if p_tier is null or p_tier not in (2,3) or p_renewal is null or p_renewal not in ('manual','automatic') then raise exception 'Invalid plan'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user::text,0));
 select * into member from public.ggc_memberships where user_id=p_user;
 if member.clock_paused_at is not null then member.valid_until:=member.valid_until+greatest(now()-member.clock_paused_at,interval '0'); end if;
 if member.auto_renew or exists(select 1 from public.ggc_billing_accounts where user_id=p_user and subscription_id is not null and subscription_status in ('active','trialing','past_due','unpaid','incomplete','paused')) then raise exception 'Manage your existing subscription first'; end if;
 if member.user_id is not null and ((member.complimentary and member.valid_until is null) or (member.valid_until>now() and member.tier<>p_tier)) then raise exception 'Existing membership must be reviewed before changing tier'; end if;
 update public.ggc_billing_orders set state='expired' where user_id=p_user and state='pending' and expires_at<now();
 select * into result from public.ggc_billing_orders where user_id=p_user and state='pending';
 if found then
  if result.tier<>p_tier or result.renewal<>p_renewal then raise exception 'Finish or wait for the current checkout before changing plans'; end if;
  return result;
 end if;
 insert into public.ggc_billing_orders(id,user_id,tier,renewal,expires_at) values(gen_random_uuid(),p_user,p_tier,p_renewal,now()+interval '1 hour') returning * into result;
 return result;
end $function$;

create or replace function private.ggc_membership_creation_guard() returns trigger
language plpgsql security invoker set search_path='' as $$
declare required_tier integer; effective_tier integer; actor uuid:=auth.uid(); enabled boolean;
begin
 if new.kind not in ('societies','comps','leagues') or new.deleted then return new; end if;
 if tg_op='UPDATE' then
   if not old.deleted then
     -- Prevent turning a standalone event into a new linked event to bypass the creation gate.
     if new.kind<>'comps' or not (coalesce((new.data->>'format'='eclectic' and new.data->>'format' is distinct from old.data->>'format'),false) or exists (
       select 1 from unnest(array['leagueId','matchplaySeriesId','teamEventId','interClubSeriesId']) k
       where nullif(new.data->>k,'') is not null and new.data->>k is distinct from old.data->>k
     )) then return new; end if;
     required_tier:=3;
   end if;
 end if;
 if required_tier is null then
   required_tier:=case when new.kind='leagues' then 3 when new.kind='comps' and
   (exists(select 1 from unnest(array['leagueId','matchplaySeriesId','teamEventId','interClubSeriesId']) k where nullif(new.data->>k,'') is not null)
    or new.data->>'format'='eclectic') then 3 else 2 end;
 end if;
 -- Maintenance operations without a user session are not customer creation requests.
 if actor is null then return new; end if;
 select enforcement_enabled into enabled from public.ggc_membership_settings where singleton;
 if enabled is false then return new; end if;
 if exists(select 1 from public.ggc_platform_admins where user_id=actor) then return new; end if;
 select tier into effective_tier from public.ggc_memberships where user_id=actor and (valid_until>coalesce(clock_paused_at,now()) or (complimentary and valid_until is null));
 if coalesce(effective_tier,1)<required_tier then
   raise exception using errcode='42501',message=case when required_tier=3 then 'GGC_MEMBERSHIP_PRO_REQUIRED' else 'GGC_MEMBERSHIP_ORGANISER_REQUIRED' end;
 end if;
 return new;
end $$;
