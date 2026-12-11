-- Repair chat push claim for isolated databases already running the first migration.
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


