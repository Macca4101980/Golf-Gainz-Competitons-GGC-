-- Move outstanding legacy invitations to the same transactional policy.
-- A conflicting v2 decision is authoritative and is never reopened.
do $migration$
declare r record; v_id uuid; v_created timestamptz;
begin
 for r in
   select legacy.record_id,legacy.data,g.record_id as group_id
   from public.ggc_records legacy
   join public.ggc_records g on g.kind='societies' and g.record_id=legacy.data->>'societyId' and not g.deleted
   join public.ggc_records p on p.kind='players' and p.record_id=legacy.data->>'playerId' and not p.deleted
   where legacy.kind='societyInvites' and not legacy.deleted and legacy.data->>'status'='pending'
   and exists(select 1 from public.ggc_group_memberships m where m.group_id=g.record_id and m.role='owner')
 loop
   begin v_created:=(r.data->>'createdAt')::timestamptz;
   exception when invalid_datetime_format or datetime_field_overflow then v_created:=null; end;
   -- Undated old prompts expire instead of acquiring a fresh seven-day window.
   v_created:=coalesce(v_created,now()-interval '168 hours');
   v_id:=null;
   insert into public.ggc_group_invitations_v2(group_id,invited_player_id,invited_by_player_id,created_at,status)
   values(r.group_id,r.data->>'playerId',r.data->>'fromId',v_created,
     case when v_created+interval '168 hours'<=now() then 'expired' else 'pending' end)
   on conflict(group_id,invited_player_id) do nothing returning id into v_id;
   if v_id is not null then
     insert into public.ggc_group_memberships(group_id,player_id,role)
     values(r.group_id,r.data->>'playerId','member') on conflict(group_id,player_id) do nothing;
     perform private.ggc_sync_group_record(r.group_id);
   end if;
 end loop;
 -- Close legacy copies. Active prompts are now supplied by the v2 RPC.
 update public.ggc_records set data=data||jsonb_build_object('status','superseded','updatedAt',now()),
   version=version+1,updated_at=now()
 where kind='societyInvites' and not deleted and data->>'status'='pending';
end;
$migration$;
