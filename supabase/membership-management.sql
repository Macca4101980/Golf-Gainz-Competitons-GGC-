-- Isolated membership/support management. No golf records are modified.
create table public.ggc_membership_audit (
 id uuid primary key default gen_random_uuid(), actor_id uuid references auth.users(id),
 user_id uuid not null references auth.users(id), action text not null,
 reason text not null check(length(reason) between 3 and 1000),
 before_state jsonb, after_state jsonb, created_at timestamptz not null default now()
);
create index on public.ggc_membership_audit(user_id,created_at desc);
create table public.ggc_support_tickets (
 id uuid primary key, user_id uuid not null references auth.users(id),
 category text not null check(category in ('problem','suggestion','save_failed')),
 subject text not null check(length(subject) between 3 and 150),
 message text not null check(length(message) between 10 and 5000),
 status text not null default 'open' check(status in ('open','investigating','resolved')),
 admin_note text not null default '' check(length(admin_note)<=5000),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index on public.ggc_support_tickets(user_id,created_at desc);
create table public.ggc_support_audit (
 id uuid primary key default gen_random_uuid(), ticket_id uuid not null references public.ggc_support_tickets(id),
 actor_id uuid not null references auth.users(id), status text not null, note text not null,
 created_at timestamptz not null default now()
);
alter table public.ggc_membership_audit enable row level security;
alter table public.ggc_support_tickets enable row level security;
alter table public.ggc_support_audit enable row level security;
revoke all on public.ggc_membership_audit,public.ggc_support_tickets,public.ggc_support_audit from public,anon,authenticated;
grant select on public.ggc_membership_audit,public.ggc_support_tickets to authenticated;
grant select,insert,update on public.ggc_membership_audit,public.ggc_support_tickets,public.ggc_support_audit to service_role;
create policy membership_audit_read on public.ggc_membership_audit for select to authenticated using(user_id=(select auth.uid()) or exists(select 1 from public.ggc_platform_admins where user_id=(select auth.uid())));
create policy support_read on public.ggc_support_tickets for select to authenticated using(user_id=(select auth.uid()) or exists(select 1 from public.ggc_platform_admins where user_id=(select auth.uid())));

-- The account directory lives in auth, so a narrowly scoped private definer is
-- required. Only service_role may execute it; the edge handler checks Super Admin.
create function private.ggc_membership_user_search(p_query text)
returns table(user_id uuid,email text,name text,tier smallint,valid_until timestamptz,complimentary boolean,auto_renew boolean)
language plpgsql security definer set search_path='' as $$
begin
 if coalesce(auth.jwt()->>'role','')<>'service_role' then raise exception using errcode='42501',message='Service role required'; end if;
 return query select u.id,u.email::text,coalesce(u.raw_user_meta_data->>'name',u.raw_user_meta_data->>'full_name',''),m.tier,m.valid_until,m.complimentary,m.auto_renew
 from auth.users u left join public.ggc_memberships m on m.user_id=u.id
 where length(trim(p_query))>=3 and (strpos(lower(u.email),lower(trim(p_query)))>0 or strpos(lower(coalesce(u.raw_user_meta_data->>'name',u.raw_user_meta_data->>'full_name','')),lower(trim(p_query)))>0 or u.id::text=trim(p_query))
 order by u.email limit 30;
end $$;
revoke all on function private.ggc_membership_user_search(text) from public,anon,authenticated;
grant usage on schema private to service_role;
grant execute on function private.ggc_membership_user_search(text) to service_role;
create function public.ggc_membership_user_search(p_query text)
returns table(user_id uuid,email text,name text,tier smallint,valid_until timestamptz,complimentary boolean,auto_renew boolean)
language sql security invoker set search_path='' as $$ select * from private.ggc_membership_user_search(p_query) $$;
revoke all on function public.ggc_membership_user_search(text) from public,anon,authenticated;
grant execute on function public.ggc_membership_user_search(text) to service_role;

create function public.ggc_admin_membership(p_actor uuid,p_user uuid,p_tier smallint,p_until timestamptz,p_unlimited boolean,p_reason text,p_request uuid)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare old_row public.ggc_memberships%rowtype; new_row public.ggc_memberships%rowtype; previous public.ggc_membership_audit%rowtype;
begin
 if not exists(select 1 from public.ggc_platform_admins where user_id=p_actor) then raise exception using errcode='42501',message='Platform administrator required'; end if;
 if p_request is null or p_tier is null or p_tier not in (2,3) or p_unlimited is null or length(trim(p_reason)) not between 3 and 1000 or (not p_unlimited and (p_until is null or p_until<=now())) or (p_unlimited and p_until is not null) then raise exception 'Invalid complimentary membership'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user::text,0));
 select * into previous from public.ggc_membership_audit where id=p_request;
 if found then
  if previous.actor_id<>p_actor or previous.user_id<>p_user or previous.action<>'complimentary_grant' or (previous.after_state->>'tier')::smallint<>p_tier or (previous.after_state->>'valid_until')::timestamptz is distinct from p_until or previous.reason<>trim(p_reason) then raise exception 'Request mismatch'; end if;
  return previous.after_state;
 end if;
 select * into old_row from public.ggc_memberships where user_id=p_user for update;
 if old_row.auto_renew then raise exception 'Cancel automatic renewal in Stripe before replacing membership'; end if;
 if old_row.complimentary and old_row.valid_until is null and old_row.user_id is not null and (not p_unlimited or old_row.tier>p_tier) then raise exception 'A complimentary grant cannot shorten unlimited access'; end if;
 if old_row.valid_until>now() and (old_row.tier>p_tier or (not p_unlimited and old_row.valid_until>p_until)) then raise exception 'A complimentary grant cannot shorten existing paid access'; end if;
 insert into public.ggc_memberships(user_id,tier,valid_until,complimentary,auto_renew)
 values(p_user,p_tier,p_until,true,false) on conflict(user_id) do update set tier=excluded.tier,valid_until=excluded.valid_until,complimentary=true,updated_at=now() returning * into new_row;
 insert into public.ggc_membership_audit(id,actor_id,user_id,action,reason,before_state,after_state) values(p_request,p_actor,p_user,'complimentary_grant',trim(p_reason),to_jsonb(old_row),to_jsonb(new_row));
 return to_jsonb(new_row);
end $$;
revoke all on function public.ggc_admin_membership(uuid,uuid,smallint,timestamptz,boolean,text,uuid) from public,anon,authenticated;
grant execute on function public.ggc_admin_membership(uuid,uuid,smallint,timestamptz,boolean,text,uuid) to service_role;

create function public.ggc_update_support(p_actor uuid,p_ticket uuid,p_status text,p_note text)
returns void language plpgsql security invoker set search_path='' as $$
begin
 if not exists(select 1 from public.ggc_platform_admins where user_id=p_actor) then raise exception using errcode='42501',message='Platform administrator required'; end if;
 if p_status is null or p_status not in ('open','investigating','resolved') or p_note is null or length(p_note)>5000 then raise exception 'Invalid support update'; end if;
 update public.ggc_support_tickets set status=p_status,admin_note=p_note,updated_at=now() where id=p_ticket;
 if not found then raise exception 'Ticket not found'; end if;
 insert into public.ggc_support_audit(ticket_id,actor_id,status,note) values(p_ticket,p_actor,p_status,p_note);
end $$;
revoke all on function public.ggc_update_support(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.ggc_update_support(uuid,uuid,text,text) to service_role;
