-- GGC group chat. Independent from scorecard data and existing Group Updates.
-- All data access is via membership-checked RPCs; no table grants for app roles.
create table if not exists public.ggc_group_chat_messages(
 id uuid primary key default gen_random_uuid(),
 group_id text not null,
 sender_player_id text not null,
 body text not null check (char_length(btrim(body)) between 1 and 4000),
 reply_to uuid references public.ggc_group_chat_messages(id) on delete set null,
 created_at timestamptz not null default now(),
 deleted_at timestamptz
);
create index if not exists ggc_chat_group_created_idx on public.ggc_group_chat_messages(group_id,created_at desc,id desc);
alter table public.ggc_group_chat_messages enable row level security;
revoke all on public.ggc_group_chat_messages from public,anon,authenticated;

create table if not exists public.ggc_group_chat_preferences(
 group_id text not null,
 player_id text not null,
 mute_notifications boolean not null default false,
 last_read_at timestamptz,
 updated_at timestamptz not null default now(),
 primary key(group_id,player_id)
);
alter table public.ggc_group_chat_preferences enable row level security;
revoke all on public.ggc_group_chat_preferences from public,anon,authenticated;

create table if not exists public.ggc_group_chat_moderation(
 group_id text not null,
 player_id text not null,
 muted_until timestamptz not null,
 muted_by_player_id text not null,
 updated_at timestamptz not null default now(),
 primary key(group_id,player_id)
);
alter table public.ggc_group_chat_moderation enable row level security;
revoke all on public.ggc_group_chat_moderation from public,anon,authenticated;

create or replace function public.ggc_group_chat_feed(p_group_id text,p_limit integer default 100)
returns table(id uuid,group_id text,sender_player_id text,sender_name text,body text,reply_to uuid,reply_sender_name text,reply_body text,created_at timestamptz)
language plpgsql stable security definer set search_path='' as $fn$
begin
 if auth.uid() is null or not private.ggc_updates_group_member(p_group_id) then
   raise exception 'GGC_GROUP_MEMBER_REQUIRED';
 end if;
 return query
 select m.id,m.group_id,m.sender_player_id,coalesce(p.data->>'name','Golfer'),
        case when m.deleted_at is null then m.body else 'Message deleted' end,
        m.reply_to,coalesce(rp.data->>'name','Golfer'),
        case when reply.id is null then null when reply.deleted_at is not null then 'Message deleted' else left(reply.body,180) end,
        m.created_at
 from (select msg.* from public.ggc_group_chat_messages msg where msg.group_id=p_group_id order by msg.created_at desc,msg.id desc limit greatest(1,least(coalesce(p_limit,100),150))) m
 left join public.ggc_records p on p.kind='players' and p.record_id=m.sender_player_id and not p.deleted
 left join public.ggc_group_chat_messages reply on reply.id=m.reply_to and reply.group_id=m.group_id
 left join public.ggc_records rp on rp.kind='players' and rp.record_id=reply.sender_player_id and not rp.deleted
 order by m.created_at asc,m.id asc;
end;
$fn$;

create or replace function public.ggc_group_chat_send(p_group_id text,p_body text,p_reply_to uuid default null)
returns uuid language plpgsql security definer set search_path='' as $fn$
declare actor text; target uuid; result uuid; until_time timestamptz;
begin
 actor:=private.ggc_current_player_id();
 if actor is null or not private.ggc_updates_group_member(p_group_id) then
  raise exception 'GGC_GROUP_MEMBER_REQUIRED';
 end if;
 if char_length(btrim(coalesce(p_body,''))) not between 1 and 4000 then
  raise exception 'GGC_CHAT_MESSAGE_INVALID';
 end if;
 select muted_until into until_time from public.ggc_group_chat_moderation
 where group_id=p_group_id and player_id=actor;
 if until_time>now() then raise exception 'GGC_CHAT_MEMBER_MUTED'; end if;
 if p_reply_to is not null then
   select id into target from public.ggc_group_chat_messages
   where id=p_reply_to and group_id=p_group_id and deleted_at is null;
   if target is null then raise exception 'GGC_CHAT_REPLY_NOT_FOUND'; end if;
 end if;
 insert into public.ggc_group_chat_messages(group_id,sender_player_id,body,reply_to)
 values(p_group_id,actor,btrim(p_body),target) returning id into result;
 return result;
end;
$fn$;

create or replace function public.ggc_group_chat_set_notifications(p_group_id text,p_muted boolean)
returns boolean language plpgsql security definer set search_path='' as $fn$
declare actor text;
begin
 actor:=private.ggc_current_player_id();
 if actor is null or not private.ggc_updates_group_member(p_group_id) then raise exception 'GGC_GROUP_MEMBER_REQUIRED'; end if;
 insert into public.ggc_group_chat_preferences(group_id,player_id,mute_notifications)
 values(p_group_id,actor,coalesce(p_muted,false))
 on conflict(group_id,player_id) do update set
 mute_notifications=excluded.mute_notifications,updated_at=now();
 return coalesce(p_muted,false);
end;
$fn$;

create or replace function public.ggc_group_chat_my_settings(p_group_id text)
returns table(mute_notifications boolean,last_read_at timestamptz,muted_until timestamptz)
language plpgsql stable security definer set search_path='' as $fn$
declare actor text;
begin
 actor:=private.ggc_current_player_id();
 if actor is null or not private.ggc_updates_group_member(p_group_id) then raise exception 'GGC_GROUP_MEMBER_REQUIRED'; end if;
 return query select coalesce(p.mute_notifications,false),p.last_read_at,m.muted_until
 from (select 1) z
 left join public.ggc_group_chat_preferences p on p.group_id=p_group_id and p.player_id=actor
 left join public.ggc_group_chat_moderation m on m.group_id=p_group_id and m.player_id=actor and m.muted_until>now();
end;
$fn$;

create or replace function public.ggc_group_chat_mark_read(p_group_id text)
returns void language plpgsql security definer set search_path='' as $fn$
declare actor text;
begin
 actor:=private.ggc_current_player_id();
 if actor is null or not private.ggc_updates_group_member(p_group_id) then raise exception 'GGC_GROUP_MEMBER_REQUIRED'; end if;
 insert into public.ggc_group_chat_preferences(group_id,player_id,last_read_at)
 values(p_group_id,actor,now())
 on conflict(group_id,player_id) do update set last_read_at=excluded.last_read_at,updated_at=now();
end;
$fn$;

create or replace function public.ggc_group_chat_mute_member(p_group_id text,p_player_id text,p_minutes integer default 60)
returns timestamptz language plpgsql security definer set search_path='' as $fn$
declare actor text; actor_role text; target_role text; until_time timestamptz;
begin
 actor:=private.ggc_current_player_id();
 select role into actor_role from public.ggc_group_memberships where group_id=p_group_id and player_id=actor;
 select role into target_role from public.ggc_group_memberships where group_id=p_group_id and player_id=p_player_id;
 if actor is null or actor_role not in ('owner','admin') or target_role is null then raise exception 'GGC_CHAT_MUTE_FORBIDDEN'; end if;
 if target_role='owner' or (actor_role='admin' and target_role<>'member') or actor=p_player_id
 then raise exception 'GGC_CHAT_MUTE_FORBIDDEN'; end if;
 if coalesce(p_minutes,0)=0 then
  delete from public.ggc_group_chat_moderation where group_id=p_group_id and player_id=p_player_id;
  return null;
 end if;
 if p_minutes not in (60,480,1440,10080,-1) then raise exception 'GGC_CHAT_MUTE_DURATION_INVALID'; end if;
 until_time:=case when p_minutes=-1 then 'infinity'::timestamptz else now()+make_interval(mins=>p_minutes) end;
 insert into public.ggc_group_chat_moderation(group_id,player_id,muted_until,muted_by_player_id)
 values(p_group_id,p_player_id,until_time,actor)
 on conflict(group_id,player_id) do update set muted_until=excluded.muted_until,muted_by_player_id=excluded.muted_by_player_id,updated_at=now();
 return until_time;
end;
$fn$;

create or replace function public.ggc_group_chat_member_mutes(p_group_id text)
returns table(player_id text,muted_until timestamptz)
language plpgsql stable security definer set search_path='' as $fn$
declare actor text;
begin
 actor:=private.ggc_current_player_id();
 if actor is null or not private.ggc_updates_group_admin(p_group_id) then raise exception 'GGC_GROUP_ADMIN_REQUIRED'; end if;
 return query select m.player_id,m.muted_until from public.ggc_group_chat_moderation m
 where m.group_id=p_group_id and m.muted_until>now();
end;
$fn$;

-- A chat poll is a genuine Group Updates poll, so existing voting, results and
-- notifications continue to work. Only the announcement option is admin-only.
create or replace function public.ggc_group_chat_publish_poll(p_group_id text,p_question text,p_options jsonb,p_closes_at timestamptz default null)
returns uuid language plpgsql security definer set search_path='' as $fn$
declare actor text; result uuid; muted_until timestamptz;
begin
 actor:=private.ggc_current_player_id();
 if actor is null or not private.ggc_updates_group_member(p_group_id) then raise exception 'GGC_GROUP_MEMBER_REQUIRED'; end if;
 select m.muted_until into muted_until from public.ggc_group_chat_moderation m
 where m.group_id=p_group_id and m.player_id=actor;
 if muted_until>now() then raise exception 'GGC_CHAT_MEMBER_MUTED'; end if;
 if char_length(btrim(coalesce(p_question,''))) not between 1 and 120 or
    p_options is null or jsonb_typeof(p_options)<>'array' then raise exception 'GGC_INVALID_POLL'; end if;
 if jsonb_array_length(p_options) not between 2 and 10 or exists(
   select 1 from jsonb_array_elements(p_options) option
   where coalesce(option->>'id','')='' or char_length(btrim(coalesce(option->>'label',''))) not between 1 and 100
 ) or (select count(distinct option->>'id') from jsonb_array_elements(p_options) option)<>jsonb_array_length(p_options)
 then raise exception 'GGC_INVALID_POLL_OPTIONS'; end if;
 if p_closes_at is not null and p_closes_at<=now() then raise exception 'GGC_POLL_CLOSE_IN_PAST'; end if;
 insert into public.ggc_group_updates(group_id,kind,title,body,options,closes_at,created_by_player_id)
 values(p_group_id,'poll',btrim(p_question),'',p_options,p_closes_at,actor) returning id into result;
 insert into public.ggc_group_update_reads(update_id,player_id) values(result,actor);
 return result;
end;
$fn$;

create or replace function public.ggc_group_chat_delete_message(p_message_id uuid)
returns boolean language plpgsql security definer set search_path='' as $fn$
declare actor text; msg public.ggc_group_chat_messages%rowtype; actor_role text; sender_role text;
begin
 actor:=private.ggc_current_player_id();
 select * into msg from public.ggc_group_chat_messages where id=p_message_id for update;
 if actor is null or msg.id is null or not private.ggc_updates_group_member(msg.group_id) then raise exception 'GGC_GROUP_MEMBER_REQUIRED'; end if;
 select role into actor_role from public.ggc_group_memberships where group_id=msg.group_id and player_id=actor;
 select role into sender_role from public.ggc_group_memberships where group_id=msg.group_id and player_id=msg.sender_player_id;
 if actor<>msg.sender_player_id and not (actor_role='owner' or (actor_role='admin' and sender_role='member')) then
  raise exception 'GGC_CHAT_DELETE_FORBIDDEN';
 end if;
 update public.ggc_group_chat_messages set deleted_at=now() where id=p_message_id and deleted_at is null;
 return found;
end;
$fn$;

-- Separate queue for chat push messages. Existing Group Updates pushes (including
-- announcements) are intentionally unaffected by personal chat mute settings.
create table if not exists public.ggc_chat_push_deliveries(
 id uuid primary key default gen_random_uuid(),
 message_id uuid not null references public.ggc_group_chat_messages(id) on delete cascade,
 subscription_id uuid not null references public.ggc_push_subscriptions(id) on delete cascade,
 status text not null default 'pending' check(status in ('pending','processing','delivered','failed')),
 attempts int not null default 0,attempted_at timestamptz,delivered_at timestamptz,error_text text,
 unique(message_id,subscription_id)
);
alter table public.ggc_chat_push_deliveries enable row level security;
revoke all on public.ggc_chat_push_deliveries from public,anon,authenticated;

create or replace function public.ggc_claim_chat_push_deliveries(p_limit integer default 100)
returns table(delivery_id uuid,subscription_id uuid,subscription jsonb,message_id uuid,title text,body text,url text)
language plpgsql security definer set search_path='' as $fn$
begin
 insert into public.ggc_chat_push_deliveries(message_id,subscription_id)
 select m.id,s.id from public.ggc_group_chat_messages m
 join public.ggc_push_subscriptions s on s.enabled and s.player_id<>m.sender_player_id
 join public.ggc_group_memberships member on member.group_id=m.group_id and member.player_id=s.player_id
 left join public.ggc_group_chat_preferences prefs on prefs.group_id=m.group_id and prefs.player_id=s.player_id
 where m.deleted_at is null and m.created_at>now()-interval '7 days'
   and coalesce(prefs.mute_notifications,false)=false
   and (prefs.player_id is null or (m.created_at>coalesce(prefs.last_read_at,'epoch'::timestamptz) and m.created_at>=prefs.updated_at))
 on conflict on constraint ggc_chat_push_deliveries_message_id_subscription_id_key do nothing;
 return query
 with picked as (
 select d.id from public.ggc_chat_push_deliveries d
 join public.ggc_group_chat_messages m on m.id=d.message_id
 join public.ggc_push_subscriptions s on s.id=d.subscription_id and s.enabled
 join public.ggc_group_memberships member on member.group_id=m.group_id and member.player_id=s.player_id
 left join public.ggc_group_chat_preferences prefs on prefs.group_id=m.group_id and prefs.player_id=s.player_id
 where (d.status='pending' or (d.status='processing' and d.attempted_at<now()-interval '5 minutes'))
 and m.deleted_at is null and coalesce(prefs.mute_notifications,false)=false
   and (prefs.player_id is null or (m.created_at>coalesce(prefs.last_read_at,'epoch'::timestamptz) and m.created_at>=prefs.updated_at))
 order by d.id limit greatest(1,least(coalesce(p_limit,100),500)) for update of d skip locked
 ), claimed as (
 update public.ggc_chat_push_deliveries d set status='processing',attempts=d.attempts+1,attempted_at=now()
 from picked where d.id=picked.id returning d.*
 )
 select d.id,s.id,s.subscription,m.id,coalesce(p.data->>'name','GGC member')||' · Group chat',left(m.body,160),'/?tab=groups&group='||m.group_id
 from claimed d join public.ggc_push_subscriptions s on s.id=d.subscription_id
 join public.ggc_group_chat_messages m on m.id=d.message_id
 left join public.ggc_records p on p.kind='players' and p.record_id=m.sender_player_id and not p.deleted;
end;
$fn$;

create or replace function public.ggc_finish_chat_push_delivery(p_delivery_id uuid,p_success boolean,p_disable_subscription boolean default false,p_error text default null)
returns void language plpgsql security definer set search_path='' as $fn$
declare sub_id uuid;
begin
 update public.ggc_chat_push_deliveries set status=case when p_success then 'delivered' else 'failed' end,
 delivered_at=case when p_success then now() end,error_text=left(coalesce(p_error,''),1000)
 where id=p_delivery_id returning subscription_id into sub_id;
 if p_success then update public.ggc_push_subscriptions set last_success_at=now() where id=sub_id;
 elsif p_disable_subscription then update public.ggc_push_subscriptions set enabled=false,updated_at=now() where id=sub_id; end if;
end;
$fn$;

-- Existing push queue: respect group chat mute settings for regular polls,
-- but NEVER suppress announcements; those are the requested break-through alerts.
create or replace function public.ggc_claim_push_deliveries(p_limit integer default 100)
returns table(delivery_id uuid,subscription_id uuid,subscription jsonb,update_id uuid,title text,body text,url text)
language plpgsql security definer set search_path='' as $fn$
begin
 insert into public.ggc_push_deliveries(update_id,subscription_id)
 select u.id,s.id from public.ggc_group_updates u
 join public.ggc_push_subscriptions s on s.enabled and (u.source_type='system' or s.player_id<>u.created_by_player_id) and (
  (u.audience='member' and s.player_id=u.target_player_id)
  or (u.audience='group' and exists(select 1 from public.ggc_group_memberships m where m.group_id=u.group_id and m.player_id=s.player_id))
  or (u.audience='admins' and exists(select 1 from public.ggc_group_memberships m where m.group_id=u.group_id and m.player_id=s.player_id and m.role in('owner','admin')))
 )
 left join public.ggc_group_chat_preferences prefs on prefs.group_id=u.group_id and prefs.player_id=s.player_id
 where u.deleted_at is null and u.created_at>now()-interval '7 days'
   and (u.kind='announcement' or (coalesce(prefs.mute_notifications,false)=false and (prefs.player_id is null or u.created_at>=prefs.updated_at)))
 on conflict on constraint ggc_push_deliveries_update_id_subscription_id_key do nothing;
 return query
 with picked as (
  select d.id from public.ggc_push_deliveries d
  join public.ggc_group_updates u on u.id=d.update_id
  join public.ggc_push_subscriptions s on s.id=d.subscription_id
  left join public.ggc_group_chat_preferences prefs on prefs.group_id=u.group_id and prefs.player_id=s.player_id
  where (d.status='pending' or (d.status='processing' and d.attempted_at<now()-interval '5 minutes'))
   and (u.kind='announcement' or (coalesce(prefs.mute_notifications,false)=false and (prefs.player_id is null or u.created_at>=prefs.updated_at)))
   and s.enabled
  order by d.id limit greatest(1,least(coalesce(p_limit,100),500)) for update of d skip locked
 ), claimed as (
  update public.ggc_push_deliveries d set status='processing',attempts=d.attempts+1,attempted_at=now() from picked where d.id=picked.id returning d.*
 )
 select d.id,s.id,s.subscription,u.id,u.title,u.body,'/?tab=updates&update='||u.id::text
 from claimed d join public.ggc_push_subscriptions s on s.id=d.subscription_id join public.ggc_group_updates u on u.id=d.update_id;
end;
$fn$;

revoke all on function public.ggc_group_chat_feed(text,integer),public.ggc_group_chat_send(text,text,uuid),
 public.ggc_group_chat_set_notifications(text,boolean),public.ggc_group_chat_my_settings(text),
 public.ggc_group_chat_mark_read(text),public.ggc_group_chat_mute_member(text,text,integer),
 public.ggc_group_chat_member_mutes(text),public.ggc_group_chat_publish_poll(text,text,jsonb,timestamptz),
 public.ggc_group_chat_delete_message(uuid) from public,anon;
grant execute on function public.ggc_group_chat_feed(text,integer),public.ggc_group_chat_send(text,text,uuid),
 public.ggc_group_chat_set_notifications(text,boolean),public.ggc_group_chat_my_settings(text),
 public.ggc_group_chat_mark_read(text),public.ggc_group_chat_mute_member(text,text,integer),
 public.ggc_group_chat_member_mutes(text),public.ggc_group_chat_publish_poll(text,text,jsonb,timestamptz),
 public.ggc_group_chat_delete_message(uuid) to authenticated;
revoke all on function public.ggc_claim_chat_push_deliveries(integer),public.ggc_finish_chat_push_delivery(uuid,boolean,boolean,text)
 from public,anon,authenticated;
grant execute on function public.ggc_claim_chat_push_deliveries(integer),public.ggc_finish_chat_push_delivery(uuid,boolean,boolean,text) to service_role;
