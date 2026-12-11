-- Server-authoritative unread chat counts, independent of manually dismissed Updates.
-- Existing group chat schema/data remains untouched.
create or replace function public.ggc_chat_unread_overview()
returns table(group_id text,unread_count bigint,latest_message_at timestamptz,latest_sender text,latest_preview text)
language plpgsql stable security definer set search_path='' as $fn$
declare actor text;
begin
 actor:=private.ggc_current_player_id();
 if auth.uid() is null or actor is null then raise exception 'GGC_GOLFER_IDENTITY_REQUIRED'; end if;
 return query
 select m.group_id,
  count(c.id) filter(where c.deleted_at is null and c.sender_player_id<>actor
    and c.created_at>coalesce(p.last_read_at,'epoch'::timestamptz))::bigint,
  max(c.created_at),
  (select coalesce(g.data->>'name','Golfer') from public.ggc_group_chat_messages n
    left join public.ggc_records g on g.kind='players' and g.record_id=n.sender_player_id and not g.deleted
    where n.group_id=m.group_id and n.deleted_at is null order by n.created_at desc,n.id desc limit 1),
  (select left(n.body,130) from public.ggc_group_chat_messages n where n.group_id=m.group_id
    and n.deleted_at is null order by n.created_at desc,n.id desc limit 1)
 from public.ggc_group_memberships m
 left join public.ggc_group_chat_preferences p on p.group_id=m.group_id and p.player_id=actor
 left join public.ggc_group_chat_messages c on c.group_id=m.group_id
 where m.player_id=actor
 group by m.group_id,p.last_read_at;
end;
$fn$;
revoke all on function public.ggc_chat_unread_overview() from public,anon;
grant execute on function public.ggc_chat_unread_overview() to authenticated;

-- Used only by the secured push delivery service to set exact badge counts,
-- including messages in other groups. Cannot be called by ordinary clients.
create or replace function public.ggc_chat_unread_for_player(p_player_id text)
returns bigint language sql stable security definer set search_path='' as $fn$
 select count(*)::bigint
 from public.ggc_group_chat_messages c
 join public.ggc_group_memberships m on m.group_id=c.group_id and m.player_id=p_player_id
 left join public.ggc_group_chat_preferences prefs on prefs.group_id=c.group_id and prefs.player_id=p_player_id
 where c.deleted_at is null and c.sender_player_id<>p_player_id
 and c.created_at>coalesce(prefs.last_read_at,'epoch'::timestamptz);
$fn$;
revoke all on function public.ggc_chat_unread_for_player(text) from public,anon,authenticated;
grant execute on function public.ggc_chat_unread_for_player(text) to service_role;
