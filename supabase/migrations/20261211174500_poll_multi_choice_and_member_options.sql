-- Poll enhancement: multiple selections and member-proposed choices.
-- Original single-choice polls and voting RPC remain compatible.
create table if not exists public.ggc_group_poll_settings(
 update_id uuid primary key references public.ggc_group_updates(id) on delete cascade,
 allow_multiple boolean not null default false,
 allow_add_options boolean not null default false
);
alter table public.ggc_group_poll_settings enable row level security;
revoke all on public.ggc_group_poll_settings from public,anon,authenticated;

create table if not exists public.ggc_group_poll_multi_votes(
 update_id uuid not null references public.ggc_group_updates(id) on delete cascade,
 player_id text not null,
 option_id text not null,
 updated_at timestamptz not null default now(),
 primary key(update_id,player_id,option_id)
);
create index if not exists ggc_group_poll_multi_votes_poll_idx on public.ggc_group_poll_multi_votes(update_id,option_id);
alter table public.ggc_group_poll_multi_votes enable row level security;
revoke all on public.ggc_group_poll_multi_votes from public,anon,authenticated;

create or replace function public.ggc_group_chat_publish_poll_v2(
 p_group_id text,p_question text,p_options jsonb,
 p_closes_at timestamptz default null,p_allow_multiple boolean default false,p_allow_add_options boolean default false
) returns uuid language plpgsql security definer set search_path='' as $fn$
declare new_poll uuid;
begin
 -- Existing publisher enforces membership, mute and option validity.
 new_poll:=public.ggc_group_chat_publish_poll(p_group_id,p_question,p_options,p_closes_at);
 insert into public.ggc_group_poll_settings(update_id,allow_multiple,allow_add_options)
 values(new_poll,coalesce(p_allow_multiple,false),coalesce(p_allow_add_options,false));
 return new_poll;
end;
$fn$;

-- Unified client response: settings, selections, and counts for every poll
-- visible to the signed-in member. No private voting identities are exposed.
create or replace function public.ggc_my_group_poll_enhancements()
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
declare actor text;
begin
 actor:=private.ggc_current_player_id();
 if actor is null then raise exception 'GGC_GOLFER_IDENTITY_REQUIRED'; end if;
 return coalesce((
  with accessible as(
    select u.id,coalesce(s.allow_multiple,false) allow_multiple,
      coalesce(s.allow_add_options,false) allow_add_options
    from public.ggc_group_updates u
    left join public.ggc_group_poll_settings s on s.update_id=u.id
    where u.kind='poll' and u.deleted_at is null
      and private.ggc_updates_group_member(u.group_id)
    order by u.created_at desc limit 250
  ),
  combined as(
    select v.update_id,v.player_id,v.option_id from public.ggc_group_update_votes v
    join accessible a on a.id=v.update_id where not a.allow_multiple
    union all
    select v.update_id,v.player_id,v.option_id from public.ggc_group_poll_multi_votes v
    join accessible a on a.id=v.update_id where a.allow_multiple
  )
  select jsonb_object_agg(a.id::text,
    jsonb_build_object(
      'allow_multiple',a.allow_multiple,
      'allow_add_options',a.allow_add_options,
      'my_options',coalesce((select jsonb_agg(c.option_id) from combined c where c.update_id=a.id and c.player_id=actor),'[]'::jsonb),
      'vote_counts',coalesce((select jsonb_object_agg(k.option_id,k.votes) from
         (select c.option_id,count(*)::int votes from combined c where c.update_id=a.id group by c.option_id) k),'{}'::jsonb),
      'voters',(select count(distinct c.player_id)::int from combined c where c.update_id=a.id)
    )
  ) from accessible a
 ),'{}'::jsonb);
end;
$fn$;

-- Replaces one's selections atomically, with a strict one-choice check for legacy polls.
create or replace function public.ggc_vote_group_poll_choices(p_update_id uuid,p_option_ids text[])
returns void language plpgsql security definer set search_path='' as $fn$
declare actor text; item public.ggc_group_updates%rowtype; multi boolean; clean text[]; n integer;
begin
 actor:=private.ggc_current_player_id();
 select * into item from public.ggc_group_updates where id=p_update_id and deleted_at is null for update;
 if actor is null or item.id is null or not private.ggc_updates_group_member(item.group_id) then raise exception 'GGC_GROUP_MEMBER_REQUIRED'; end if;
 if item.kind<>'poll' or (item.closes_at is not null and item.closes_at<=now()) then raise exception 'GGC_POLL_CLOSED'; end if;
 select coalesce(s.allow_multiple,false) into multi from public.ggc_group_poll_settings s where s.update_id=p_update_id;
 multi:=coalesce(multi,false);
 clean:=array(select distinct btrim(v) from unnest(coalesce(p_option_ids,'{}'::text[])) v where nullif(btrim(v),'') is not null);
 n:=coalesce(array_length(clean,1),0);
 if n>10 or (not multi and n>1) then raise exception 'GGC_POLL_TOO_MANY_CHOICES'; end if;
 if exists(select 1 from unnest(clean) v where not exists(
   select 1 from jsonb_array_elements(item.options) o where o->>'id'=v
 )) then raise exception 'GGC_INVALID_POLL_OPTION'; end if;
 if multi then
  delete from public.ggc_group_poll_multi_votes where update_id=p_update_id and player_id=actor;
  insert into public.ggc_group_poll_multi_votes(update_id,player_id,option_id)
  select p_update_id,actor,x from unnest(clean) x;
 else
  if n=0 then delete from public.ggc_group_update_votes where update_id=p_update_id and player_id=actor;
  else
   insert into public.ggc_group_update_votes(update_id,player_id,option_id)
   values(p_update_id,actor,clean[1])
   on conflict(update_id,player_id) do update set option_id=excluded.option_id,updated_at=now();
  end if;
 end if;
 insert into public.ggc_group_update_reads(update_id,player_id) values(p_update_id,actor)
 on conflict(update_id,player_id) do update set read_at=now();
end;
$fn$;

create or replace function public.ggc_group_poll_add_choice(p_update_id uuid,p_label text)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare actor text; item public.ggc_group_updates%rowtype; new_id text; clean text; new_option jsonb;
begin
 actor:=private.ggc_current_player_id();
 select * into item from public.ggc_group_updates where id=p_update_id and deleted_at is null for update;
 if actor is null or item.id is null or not private.ggc_updates_group_member(item.group_id) then raise exception 'GGC_GROUP_MEMBER_REQUIRED'; end if;
 if item.kind<>'poll' or (item.closes_at is not null and item.closes_at<=now()) then raise exception 'GGC_POLL_CLOSED'; end if;
 if not exists(select 1 from public.ggc_group_poll_settings where update_id=p_update_id and allow_add_options) then
  raise exception 'GGC_POLL_CHOICES_LOCKED'; end if;
 clean:=btrim(coalesce(p_label,''));
 if char_length(clean) not between 1 and 100 then raise exception 'GGC_POLL_INVALID_CHOICE'; end if;
 if jsonb_array_length(item.options)>=10 then raise exception 'GGC_POLL_CHOICE_LIMIT'; end if;
 if exists(select 1 from jsonb_array_elements(item.options) o where lower(btrim(o->>'label'))=lower(clean)) then
  raise exception 'GGC_POLL_DUPLICATE_CHOICE'; end if;
 new_id:=gen_random_uuid()::text;
 new_option:=jsonb_build_object('id',new_id,'label',clean);
 update public.ggc_group_updates set options=options||jsonb_build_array(new_option),updated_at=now() where id=p_update_id;
 return new_option;
end;
$fn$;

-- Existing Updates editors may remove choices. Remove dependent multi-votes
-- so old removed options never count again.
create or replace function private.ggc_trim_removed_poll_multi_votes()
returns trigger language plpgsql security definer set search_path='' as $fn$
begin
 if new.kind='poll' then
  delete from public.ggc_group_poll_multi_votes v where v.update_id=new.id
    and not exists(select 1 from jsonb_array_elements(new.options) o where o->>'id'=v.option_id);
 else
  delete from public.ggc_group_poll_multi_votes v where v.update_id=new.id;
 end if;
 return new;
end;
$fn$;
drop trigger if exists ggc_trim_removed_poll_multi_votes on public.ggc_group_updates;
create trigger ggc_trim_removed_poll_multi_votes
after update of options,kind on public.ggc_group_updates
for each row execute function private.ggc_trim_removed_poll_multi_votes();

revoke all on function public.ggc_group_chat_publish_poll_v2(text,text,jsonb,timestamptz,boolean,boolean),
 public.ggc_my_group_poll_enhancements(),public.ggc_vote_group_poll_choices(uuid,text[]),
 public.ggc_group_poll_add_choice(uuid,text) from public,anon;
grant execute on function public.ggc_group_chat_publish_poll_v2(text,text,jsonb,timestamptz,boolean,boolean),
 public.ggc_my_group_poll_enhancements(),public.ggc_vote_group_poll_choices(uuid,text[]),
 public.ggc_group_poll_add_choice(uuid,text) to authenticated;
revoke all on function private.ggc_trim_removed_poll_multi_votes() from public,anon,authenticated;
