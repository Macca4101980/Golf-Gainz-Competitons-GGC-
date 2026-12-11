-- Compatible follow-up for isolated deployments that ran the first chat migration.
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

