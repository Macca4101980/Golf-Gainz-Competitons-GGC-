-- Personal, optional statistics. Never included in scorecard or leaderboard records.
create function private.ggc_valid_hole_stats(p_hole integer,p_data jsonb)
returns boolean language plpgsql immutable security invoker set search_path='' as $$
declare k text; v jsonb;
begin
 if jsonb_typeof(p_data)<>'object' or pg_column_size(p_data)>4096 then return false; end if;
 for k,v in select * from jsonb_each(p_data) loop
  if p_hole=0 then
   if k<>'tracking' or jsonb_typeof(v)<>'boolean' then return false; end if;
  else
   if not(k=any(array['teeShot','gir','putts','penalties','teeClub','approachClub','firstPuttFeet','note'])) then return false; end if;
   if v='null'::jsonb then continue; end if;
   if k='teeShot' and not(v#>>'{}'=any(array['fairway','left','right','penalty'])) then return false; end if;
   if k='gir' and jsonb_typeof(v)<>'boolean' then return false; end if;
   if k=any(array['putts','penalties','firstPuttFeet']) then
    if jsonb_typeof(v)<>'number' or not(v::text ~ '^[0-9]+$') then return false; end if;
    if (v::text)::numeric>(case when k='firstPuttFeet' then 300 else 20 end) then return false; end if;
   end if;
   if k=any(array['teeClub','approachClub']) and (jsonb_typeof(v)<>'string' or not(v#>>'{}' ~ '^(Driver|[357]W|[2345]H|[2-9]i|PW|AW|GW|SW|LW|4[4-9]°|5[0-9]°|6[0-4]°|Other)$')) then return false; end if;
   if k='note' and (jsonb_typeof(v)<>'string' or length(v#>>'{}')>500) then return false; end if;
  end if;
 end loop;
 return true;
end; $$;
revoke all on function private.ggc_valid_hole_stats(integer,jsonb) from public;
grant execute on function private.ggc_valid_hole_stats(integer,jsonb) to authenticated;

create table public.ggc_my_hole_stats(
 user_id uuid not null default auth.uid() references auth.users(id),
 competition_id text not null check(length(competition_id) between 1 and 256),
 round_key text not null check(length(round_key) between 1 and 256),
 player_id text not null check(length(player_id) between 1 and 256),
 hole_number smallint not null check(hole_number between 0 and 18),
 data jsonb not null default '{}' check(private.ggc_valid_hole_stats(hole_number,data)),
 updated_at timestamptz not null default now(),
 primary key(user_id,competition_id,round_key,hole_number)
);
alter table public.ggc_my_hole_stats enable row level security;
revoke all on public.ggc_my_hole_stats from anon,public;
grant select,insert,update,delete on public.ggc_my_hole_stats to authenticated;
create policy my_stats_read on public.ggc_my_hole_stats for select to authenticated using(user_id=(select auth.uid()));
create policy my_stats_insert on public.ggc_my_hole_stats for insert to authenticated with check(
 user_id=(select auth.uid()) and exists(select 1 from public.ggc_records p where p.kind='players' and not p.deleted and p.record_id=player_id and p.data->>'authUserId'=(select auth.uid())::text)
 and exists(select 1 from public.ggc_records c where c.kind='comps' and not c.deleted and c.record_id=competition_id)
);
create policy my_stats_update on public.ggc_my_hole_stats for update to authenticated using(user_id=(select auth.uid())) with check(
 user_id=(select auth.uid()) and exists(select 1 from public.ggc_records p where p.kind='players' and not p.deleted and p.record_id=player_id and p.data->>'authUserId'=(select auth.uid())::text)
 and exists(select 1 from public.ggc_records c where c.kind='comps' and not c.deleted and c.record_id=competition_id)
);
create policy my_stats_delete on public.ggc_my_hole_stats for delete to authenticated using(user_id=(select auth.uid()));

create function public.ggc_save_my_hole_stats(p_competition_id text,p_round_key text,p_player_id text,p_hole integer,p_patch jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare result jsonb;
begin
 if auth.uid() is null then raise exception 'Sign in to save your stats'; end if;
 if p_hole not between 0 and 18 or not private.ggc_valid_hole_stats(p_hole,p_patch) then raise exception 'Invalid hole stats'; end if;
 insert into public.ggc_my_hole_stats as s(user_id,competition_id,round_key,player_id,hole_number,data)
 values(auth.uid(),p_competition_id,p_round_key,p_player_id,p_hole,p_patch)
 on conflict(user_id,competition_id,round_key,hole_number) do update set data=s.data||excluded.data,updated_at=now()
 returning data into result;
 return result;
end; $$;
revoke all on function public.ggc_save_my_hole_stats(text,text,text,integer,jsonb) from public,anon;
grant execute on function public.ggc_save_my_hole_stats(text,text,text,integer,jsonb) to authenticated;
