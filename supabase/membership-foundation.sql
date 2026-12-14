-- Membership foundations. Deliberately no mutations to golf records.
create table public.ggc_membership_settings (
 singleton boolean primary key default true check(singleton),
 enforcement_enabled boolean not null default false,
 payments_enabled boolean not null default false,
 updated_at timestamptz not null default now()
);
insert into public.ggc_membership_settings(singleton) values(true);
create table public.ggc_platform_admins (
 user_id uuid primary key references auth.users(id) on delete restrict
);
create table public.ggc_memberships (
 user_id uuid primary key references auth.users(id) on delete restrict,
 tier smallint not null check(tier in (2,3)),
 valid_until timestamptz,
 complimentary boolean not null default false,
 auto_renew boolean not null default false,
 updated_at timestamptz not null default now(),
 check(valid_until is not null or complimentary)
);
create table public.ggc_membership_ledger (
 event_key text primary key,
 user_id uuid not null references auth.users(id) on delete restrict,
 tier smallint not null check(tier in (2,3)),
 source text not null check(source in ('manual_payment','subscription_payment','complimentary')),
 paid_at timestamptz not null,
 previous_until timestamptz,
 new_until timestamptz,
 created_at timestamptz not null default now()
);
alter table public.ggc_membership_settings enable row level security;
alter table public.ggc_platform_admins enable row level security;
alter table public.ggc_memberships enable row level security;
alter table public.ggc_membership_ledger enable row level security;
revoke all on public.ggc_membership_settings,public.ggc_platform_admins,public.ggc_memberships,public.ggc_membership_ledger from public,anon,authenticated;
grant select on public.ggc_membership_settings,public.ggc_memberships,public.ggc_platform_admins,public.ggc_membership_ledger to authenticated;
grant select,insert,update on public.ggc_membership_settings,public.ggc_memberships,public.ggc_platform_admins,public.ggc_membership_ledger to service_role;
create policy membership_settings_read on public.ggc_membership_settings for select to authenticated using ((select auth.uid()) is not null);
create policy membership_admin_self on public.ggc_platform_admins for select to authenticated using (user_id=(select auth.uid()));
create policy membership_self_read on public.ggc_memberships for select to authenticated using (user_id=(select auth.uid()) or exists(select 1 from public.ggc_platform_admins a where a.user_id=(select auth.uid())));
create policy membership_ledger_self_read on public.ggc_membership_ledger for select to authenticated using (user_id=(select auth.uid()) or exists(select 1 from public.ggc_platform_admins a where a.user_id=(select auth.uid())));
-- Platform admins may change settings, but cannot activate either switch in this foundation migration.
grant update on public.ggc_membership_settings to authenticated;
create policy membership_settings_admin_update on public.ggc_membership_settings for update to authenticated using (exists(select 1 from public.ggc_platform_admins a where a.user_id=(select auth.uid()))) with check (exists(select 1 from public.ggc_platform_admins a where a.user_id=(select auth.uid())) and not enforcement_enabled and not payments_enabled);
-- Service-only renewal primitive, atomically deduplicated and serialized per account.
create function public.ggc_extend_membership(p_user uuid,p_tier smallint,p_event text,p_paid_at timestamptz,p_source text)
returns timestamptz language plpgsql security invoker set search_path='' set timezone='UTC' as $$
declare old_row public.ggc_memberships%rowtype; prior public.ggc_membership_ledger%rowtype; expiry timestamptz;
begin
 if p_user is null or p_tier is null or p_tier not in (2,3) or p_event is null or length(trim(p_event))=0 or p_paid_at is null or p_source is null or p_source not in ('manual_payment','subscription_payment','complimentary') then raise exception 'Invalid membership renewal'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user::text,0));
 select * into prior from public.ggc_membership_ledger where event_key=p_event;
 if found then
   if prior.user_id<>p_user or prior.tier<>p_tier or prior.source<>p_source then raise exception 'Membership event mismatch'; end if;
   return prior.new_until;
 end if;
 select * into old_row from public.ggc_memberships where user_id=p_user for update;
 if found and old_row.complimentary and old_row.valid_until is null then raise exception 'Unlimited complimentary membership requires separate review'; end if;
 if found and old_row.valid_until>p_paid_at and old_row.tier<>p_tier then raise exception 'Active tier change requires a separate upgrade or downgrade flow'; end if;
 expiry:=greatest(coalesce(old_row.valid_until,p_paid_at),p_paid_at)+interval '1 year';
 insert into public.ggc_memberships(user_id,tier,valid_until,complimentary,auto_renew) values(p_user,p_tier,expiry,p_source='complimentary',false)
 on conflict(user_id) do update set tier=excluded.tier,valid_until=excluded.valid_until,complimentary=excluded.complimentary,updated_at=now();
 insert into public.ggc_membership_ledger(event_key,user_id,tier,source,paid_at,previous_until,new_until) values(p_event,p_user,p_tier,p_source,p_paid_at,old_row.valid_until,expiry);
 return expiry;
end $$;
revoke all on function public.ggc_extend_membership(uuid,smallint,text,timestamptz,text) from public,anon,authenticated;
grant execute on function public.ggc_extend_membership(uuid,smallint,text,timestamptz,text) to service_role;
