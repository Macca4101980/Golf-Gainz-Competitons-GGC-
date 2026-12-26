-- GGC-side foundation only. A trusted adapter must verify both accounts and
-- explicit consent before provisioning a link. Users cannot self-assert links.
create table public.ggc_golf_gain_links(
 user_id uuid primary key references auth.users(id),
 provider_user_id text not null check(length(provider_user_id) between 1 and 256),
 consented_at timestamptz not null,
 linked_at timestamptz not null default now(),
 revoked_at timestamptz,
 scopes text[] not null default array['round_stats:read'] check(scopes=array['round_stats:read'])
);
create unique index ggc_golf_gain_one_active_account on public.ggc_golf_gain_links(provider_user_id) where revoked_at is null;
alter table public.ggc_golf_gain_links enable row level security;
revoke all on public.ggc_golf_gain_links from public,anon,authenticated;
grant select on public.ggc_golf_gain_links to authenticated;
grant update(revoked_at) on public.ggc_golf_gain_links to authenticated;
grant all on public.ggc_golf_gain_links to service_role;
create policy my_golf_gain_link_read on public.ggc_golf_gain_links for select to authenticated using(user_id=(select auth.uid()));
create policy my_golf_gain_link_revoke on public.ggc_golf_gain_links for update to authenticated using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()) and revoked_at is not null);

create table private.ggc_golf_gain_config(
 singleton boolean primary key default true check(singleton),
 stats_test_mode boolean not null default false
);
alter table private.ggc_golf_gain_config enable row level security;
revoke all on private.ggc_golf_gain_config from public,anon,authenticated;
grant all on private.ggc_golf_gain_config to service_role;
insert into private.ggc_golf_gain_config(singleton,stats_test_mode) values(true,false);

-- Narrow boolean read of server-only configuration. No client-supplied identity.
create function private.ggc_golf_gain_test_mode()
returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and coalesce((select stats_test_mode from private.ggc_golf_gain_config where singleton),false)
$$;
revoke all on function private.ggc_golf_gain_test_mode() from public,anon;
grant execute on function private.ggc_golf_gain_test_mode() to authenticated;
create function private.ggc_can_track_golf_gain_stats()
returns boolean language sql stable security invoker set search_path='' as $$
 select auth.uid() is not null and (private.ggc_golf_gain_test_mode() or exists(select 1 from public.ggc_golf_gain_links where user_id=auth.uid() and revoked_at is null))
$$;
revoke all on function private.ggc_can_track_golf_gain_stats() from public,anon;
grant execute on function private.ggc_can_track_golf_gain_stats() to authenticated;

create function public.ggc_my_golf_gain_link_status()
returns jsonb language plpgsql stable security invoker set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'Sign in to manage Golf Gain'; end if;
 return jsonb_build_object('linked',exists(select 1 from public.ggc_golf_gain_links where user_id=auth.uid() and revoked_at is null),
  'testing',private.ggc_golf_gain_test_mode(),'linkingAvailable',false,
  'linkedAt',(select linked_at from public.ggc_golf_gain_links where user_id=auth.uid() and revoked_at is null));
end; $$;
revoke all on function public.ggc_my_golf_gain_link_status() from public,anon;
grant execute on function public.ggc_my_golf_gain_link_status() to authenticated;
create function public.ggc_unlink_golf_gain()
returns jsonb language plpgsql security invoker set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'Sign in to manage Golf Gain'; end if;
 update public.ggc_golf_gain_links set revoked_at=now() where user_id=auth.uid() and revoked_at is null;
 return public.ggc_my_golf_gain_link_status();
end; $$;
revoke all on function public.ggc_unlink_golf_gain() from public,anon;
grant execute on function public.ggc_unlink_golf_gain() to authenticated;

alter policy my_stats_insert on public.ggc_my_hole_stats with check(
 user_id=(select auth.uid()) and (select private.ggc_can_track_golf_gain_stats())
 and exists(select 1 from public.ggc_records p where p.kind='players' and not p.deleted and p.record_id=player_id and p.data->>'authUserId'=(select auth.uid())::text)
 and exists(select 1 from public.ggc_records c where c.kind='comps' and not c.deleted and c.record_id=competition_id)
);
alter policy my_stats_update on public.ggc_my_hole_stats with check(
 user_id=(select auth.uid()) and (select private.ggc_can_track_golf_gain_stats())
 and exists(select 1 from public.ggc_records p where p.kind='players' and not p.deleted and p.record_id=player_id and p.data->>'authUserId'=(select auth.uid())::text)
 and exists(select 1 from public.ggc_records c where c.kind='comps' and not c.deleted and c.record_id=competition_id)
);
create or replace function public.ggc_save_my_hole_stats(p_competition_id text,p_round_key text,p_player_id text,p_hole integer,p_patch jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare result jsonb;
begin
 if auth.uid() is null then raise exception 'Sign in to save your stats'; end if;
 if not private.ggc_can_track_golf_gain_stats() then raise exception 'Link Golf Gain to save stats'; end if;
 if p_hole not between 0 and 18 or not private.ggc_valid_hole_stats(p_hole,p_patch) then raise exception 'Invalid hole stats'; end if;
 insert into public.ggc_my_hole_stats as s(user_id,competition_id,round_key,player_id,hole_number,data)
 values(auth.uid(),p_competition_id,p_round_key,p_player_id,p_hole,p_patch)
 on conflict(user_id,competition_id,round_key,hole_number) do update set data=s.data||excluded.data,updated_at=now()
 returning data into result;
 return result;
end; $$;
