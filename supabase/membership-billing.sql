-- Stripe resource IDs stay in service-only tables. Payments remain OFF.
create table public.ggc_billing_accounts (
 user_id uuid primary key references auth.users(id), customer_id text unique not null,
 subscription_id text unique, subscription_status text, updated_at timestamptz not null default now()
);
create table public.ggc_billing_orders (
 id uuid primary key, user_id uuid not null references auth.users(id), tier smallint not null check(tier in (2,3)),
 renewal text not null check(renewal in ('manual','automatic')), session_id text unique,
 created_at timestamptz not null default now(), expires_at timestamptz not null,
 state text not null default 'pending' check(state in ('pending','paid','expired'))
);
create index on public.ggc_billing_orders(user_id,created_at desc);
create unique index ggc_one_pending_checkout on public.ggc_billing_orders(user_id) where state='pending';
create table public.ggc_billing_events (
 event_id text primary key, type text not null, object_id text not null,
 user_id uuid references auth.users(id), review_required boolean not null default false,
 created_at timestamptz not null default now()
);
alter table public.ggc_billing_accounts enable row level security;
alter table public.ggc_billing_orders enable row level security;
alter table public.ggc_billing_events enable row level security;
revoke all on public.ggc_billing_accounts,public.ggc_billing_orders,public.ggc_billing_events from public,anon,authenticated;
grant select,insert,update on public.ggc_billing_accounts,public.ggc_billing_orders,public.ggc_billing_events to service_role;
alter table public.ggc_membership_ledger add column amount_pence integer;
alter table public.ggc_membership_ledger add column currency text;

create function public.ggc_reserve_checkout(p_user uuid,p_tier smallint,p_renewal text)
returns public.ggc_billing_orders language plpgsql security invoker set search_path='' as $$
declare result public.ggc_billing_orders%rowtype; member public.ggc_memberships%rowtype;
begin
 if not (select payments_enabled from public.ggc_membership_settings where singleton) then raise exception 'Payments are switched off'; end if;
 if p_tier is null or p_tier not in (2,3) or p_renewal is null or p_renewal not in ('manual','automatic') then raise exception 'Invalid plan'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user::text,0));
 select * into member from public.ggc_memberships where user_id=p_user;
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
end $$;
revoke all on function public.ggc_reserve_checkout(uuid,smallint,text) from public,anon,authenticated;
grant execute on function public.ggc_reserve_checkout(uuid,smallint,text) to service_role;

create function public.ggc_fulfil_membership(p_user uuid,p_tier smallint,p_payment text,p_paid_at timestamptz,p_source text,p_amount integer,p_currency text,p_order uuid)
returns timestamptz language plpgsql security invoker set search_path='' as $$
declare expiry timestamptz;
begin
 if p_amount is null or p_amount<>(case when p_tier=2 then 599 when p_tier=3 then 899 else -1 end) or p_currency is distinct from 'gbp' then raise exception 'Unexpected membership payment'; end if;
 if not exists(select 1 from public.ggc_billing_orders where id=p_order and user_id=p_user and tier=p_tier and ((p_source='manual_payment' and renewal='manual') or (p_source='subscription_payment' and renewal='automatic'))) then raise exception 'Unknown checkout'; end if;
 select public.ggc_extend_membership(p_user,p_tier,p_payment,p_paid_at,p_source) into expiry;
 update public.ggc_membership_ledger set amount_pence=p_amount,currency=p_currency where event_key=p_payment;
 update public.ggc_billing_orders set state='paid' where id=p_order;
 return expiry;
end $$;
revoke all on function public.ggc_fulfil_membership(uuid,smallint,text,timestamptz,text,integer,text,uuid) from public,anon,authenticated;
grant execute on function public.ggc_fulfil_membership(uuid,smallint,text,timestamptz,text,integer,text,uuid) to service_role;
