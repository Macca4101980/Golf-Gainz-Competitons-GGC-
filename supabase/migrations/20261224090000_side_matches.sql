-- Isolated side-match metadata. No scorecard data is written here.
create table public.ggc_side_matches (
 id uuid primary key default gen_random_uuid(),
 creator uuid not null default auth.uid(),
 society_id text not null,
 mode text not null check(mode in ('stableford','stroke','match')),
 method text not null check(method in ('net','gross','betterball','aggregate')),
 allowance integer not null check(allowance between 0 and 100),
 golfers jsonb not null check(jsonb_typeof(golfers)='array' and jsonb_array_length(golfers) in (2,4)),
 created_at timestamptz not null default now()
);
alter table public.ggc_side_matches enable row level security;
revoke all on public.ggc_side_matches from anon,authenticated;
grant select,insert on public.ggc_side_matches to authenticated;

-- Validate each chosen golfer against the existing authoritative player records,
-- and require all golfers and source competitions to belong to the same group.
create function private.ggc_side_match_valid(g jsonb, s text)
returns boolean language sql stable security invoker set search_path = '' as $$
 select auth.uid() is not null
 and jsonb_array_length(g) in (2,4)
 and (select count(distinct v->>'userId') from jsonb_array_elements(g) v)=jsonb_array_length(g)
 and (select count(distinct v->>'playerId') from jsonb_array_elements(g) v)=jsonb_array_length(g)
 and exists(select 1 from jsonb_array_elements(g) v where v->>'userId'=auth.uid()::text)
 and not exists(
   select 1 from jsonb_array_elements(g) v where
   not exists(select 1 from public.ggc_records p where p.kind='players' and not p.deleted
       and p.record_id=v->>'playerId' and p.data->>'authUserId'=v->>'userId')
   or not exists(select 1 from public.ggc_records srec where srec.kind='societies' and not srec.deleted
       and srec.record_id=s and ((srec.data->'members') ? (v->>'playerId') or srec.data->>'ownerId'=v->>'playerId'
          or (srec.data->'admins') ? (v->>'playerId')))
   or not exists(select 1 from public.ggc_records c where c.kind='comps' and not c.deleted
       and c.record_id=v->>'compId' and c.data->>'societyId'=s)
 );
$$;
revoke all on function private.ggc_side_match_valid(jsonb,text) from public,anon;
grant execute on function private.ggc_side_match_valid(jsonb,text) to authenticated;

create policy side_match_participant_read on public.ggc_side_matches for select to authenticated
 using (golfers @> jsonb_build_array(jsonb_build_object('userId',(select auth.uid())::text)));
create policy side_match_creator_insert on public.ggc_side_matches for insert to authenticated
 with check (creator=(select auth.uid()) and private.ggc_side_match_valid(golfers,society_id)
 and ((jsonb_array_length(golfers)=2 and method in ('net','gross')) or
      (jsonb_array_length(golfers)=4 and method in ('betterball','aggregate')))
 and not(mode='match' and method='aggregate'));

create table public.ggc_side_match_replies (
 match_id uuid not null references public.ggc_side_matches(id) on delete cascade,
 user_id uuid not null default auth.uid(),
 decision text not null check(decision in ('accepted','declined')),
 comp_id text not null,
 day_id text,
 updated_at timestamptz not null default now(),
 primary key (match_id,user_id)
);
alter table public.ggc_side_match_replies enable row level security;
revoke all on public.ggc_side_match_replies from anon,authenticated;
grant select,insert,update on public.ggc_side_match_replies to authenticated;
create policy side_reply_participants_read on public.ggc_side_match_replies for select to authenticated
 using (exists(select 1 from public.ggc_side_matches m where m.id=match_id));
create function private.ggc_side_reply_valid(m_id uuid, u uuid, c_id text)
returns boolean language sql stable security invoker set search_path = '' as $$
 select u=auth.uid() and exists(
 select 1 from public.ggc_side_matches m join public.ggc_records c on c.kind='comps' and not c.deleted
 and c.record_id=c_id and c.data->>'societyId'=m.society_id
 where m.id=m_id and m.golfers @> jsonb_build_array(jsonb_build_object('userId',u::text))
 );
$$;
revoke all on function private.ggc_side_reply_valid(uuid,uuid,text) from public,anon;
grant execute on function private.ggc_side_reply_valid(uuid,uuid,text) to authenticated;
create policy side_reply_own_insert on public.ggc_side_match_replies for insert to authenticated
 with check(private.ggc_side_reply_valid(match_id,user_id,comp_id));
create policy side_reply_own_update on public.ggc_side_match_replies for update to authenticated
 using(user_id=(select auth.uid()))
 with check(private.ggc_side_reply_valid(match_id,user_id,comp_id));
