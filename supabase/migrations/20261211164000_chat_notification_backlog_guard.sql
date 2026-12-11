-- Follow-up for isolated databases already migrated: no delayed chat/poll alerts after unmute.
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

