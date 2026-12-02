-- Group membership starts immediately. The seven-day invitation is a chance
-- to confirm or decline membership, rather than a prerequisite for admin setup.
alter table public.ggc_group_invitations_v2
 drop constraint ggc_group_invitations_v2_status_check;
alter table public.ggc_group_invitations_v2 add constraint ggc_group_invitations_v2_status_check
 check (status in ('pending','accepted','declined','revoked','expired'));

create or replace function public.ggc_group_invite_player(p_group_id text,p_player_id text)
returns jsonb language plpgsql security definer set search_path to '' as $function$
declare v_actor text; v_group jsonb; v_id uuid; v_sync jsonb;
begin
 if auth.uid() is null then raise exception 'GGC_SIGN_IN_REQUIRED'; end if;
 v_actor:=public.ggc_group_my_player_id();
 if v_actor is null then raise exception 'GGC_GOLFER_IDENTITY_REQUIRED'; end if;
 select data into v_group from public.ggc_records
 where kind='societies' and record_id=p_group_id and not deleted for update;
 if v_group is null then raise exception 'GGC_GROUP_NOT_FOUND'; end if;
 if not exists(select 1 from public.ggc_group_memberships
   where group_id=p_group_id and player_id=v_actor and role in ('owner','admin'))
 then raise exception 'GGC_GROUP_INVITE_FORBIDDEN'; end if;
 if not exists(select 1 from public.ggc_records where kind='players' and record_id=p_player_id and not deleted)
 then raise exception 'GGC_PLAYER_NOT_FOUND'; end if;
 if exists(select 1 from public.ggc_group_memberships where group_id=p_group_id and player_id=p_player_id) then
   return jsonb_build_object('ok',true,'already_member',true,'group_id',p_group_id)
     ||private.ggc_sync_group_record(p_group_id);
 end if;
 insert into public.ggc_group_invitations_v2(group_id,invited_player_id,invited_by_player_id)
 values(p_group_id,p_player_id,v_actor)
 on conflict(group_id,invited_player_id) do update set
   status='pending',invited_by_player_id=excluded.invited_by_player_id,created_at=now(),responded_at=null
 returning id into v_id;
 insert into public.ggc_group_memberships(group_id,player_id,role) values(p_group_id,p_player_id,'member')
 on conflict(group_id,player_id) do nothing;
 v_sync:=private.ggc_sync_group_record(p_group_id);
 return jsonb_build_object('ok',true,'invitation_id',v_id,'group_id',p_group_id,'expires_at',now()+interval '168 hours')||v_sync;
end;
$function$;

-- Keep the old RPC shape for older installed PWAs, with the same cutoff.
create or replace function public.ggc_group_pending_invitations()
returns table(id uuid,group_id text,group_name text,invited_by_player_id text)
language sql stable security definer set search_path to '' as $function$
 select i.id,i.group_id,g.data->>'name',i.invited_by_player_id
 from public.ggc_group_invitations_v2 i join public.ggc_records g
 on g.kind='societies' and g.record_id=i.group_id and not g.deleted
 where auth.uid() is not null and i.invited_player_id=public.ggc_group_my_player_id()
 and i.status='pending' and i.created_at+interval '168 hours'>now()
 and exists(select 1 from public.ggc_group_memberships m where m.group_id=i.group_id and m.player_id=i.invited_player_id);
$function$;

create or replace function public.ggc_group_pending_invitations_with_expiry()
returns table(id uuid,group_id text,group_name text,invited_by_player_id text,created_at timestamptz,expires_at timestamptz)
language sql stable security definer set search_path to '' as $function$
 select i.id,i.group_id,g.data->>'name',i.invited_by_player_id,i.created_at,i.created_at+interval '168 hours'
 from public.ggc_group_invitations_v2 i join public.ggc_records g
 on g.kind='societies' and g.record_id=i.group_id and not g.deleted
 where auth.uid() is not null and i.invited_player_id=public.ggc_group_my_player_id()
 and i.status='pending' and i.created_at+interval '168 hours'>now()
 and exists(select 1 from public.ggc_group_memberships m where m.group_id=i.group_id and m.player_id=i.invited_player_id);
$function$;

create or replace function public.ggc_group_respond_invitation(p_invitation_id uuid,p_accept boolean)
returns jsonb language plpgsql security definer set search_path to '' as $function$
declare v_inv public.ggc_group_invitations_v2%rowtype; v_actor text; v_group_id text; v_role text; v_sync jsonb;
begin
 if auth.uid() is null then raise exception 'GGC_SIGN_IN_REQUIRED'; end if;
 v_actor:=public.ggc_group_my_player_id();
 if v_actor is null then raise exception 'GGC_GOLFER_IDENTITY_REQUIRED'; end if;
 if p_accept is null then raise exception 'GGC_INVITATION_RESPONSE_REQUIRED'; end if;
 select i.group_id into v_group_id from public.ggc_group_invitations_v2 i
 where i.id=p_invitation_id and i.invited_player_id=v_actor;
 if v_group_id is null then raise exception 'GGC_INVITATION_NOT_FOUND'; end if;
 -- Match the invite writer's lock order; the second read sees any renewal.
 perform 1 from public.ggc_records where kind='societies' and record_id=v_group_id and not deleted for update;
 if not found then return jsonb_build_object('ok',false,'reason','group_not_found'); end if;
 select * into v_inv from public.ggc_group_invitations_v2 where id=p_invitation_id for update;
 if v_inv.status='expired' or (v_inv.status='pending' and v_inv.created_at+interval '168 hours'<=clock_timestamp()) then
   update public.ggc_group_invitations_v2 set status='expired',responded_at=null where id=p_invitation_id;
   return jsonb_build_object('ok',true,'expired',true,'group_id',v_group_id);
 end if;
 if v_inv.status<>'pending' then return jsonb_build_object('ok',true,'already_responded',true,'group_id',v_group_id); end if;
 select role into v_role from public.ggc_group_memberships where group_id=v_group_id and player_id=v_actor for update;
 if v_role is null then
   update public.ggc_group_invitations_v2 set status='revoked',responded_at=now() where id=p_invitation_id;
   return jsonb_build_object('ok',true,'revoked',true,'group_id',v_group_id);
 end if;
 if not p_accept and v_role='owner' then return jsonb_build_object('ok',false,'reason','owner_must_transfer'); end if;
 update public.ggc_group_invitations_v2 set status=case when p_accept then 'accepted' else 'declined' end,responded_at=now()
 where id=p_invitation_id;
 if not p_accept then
   delete from public.ggc_group_memberships where group_id=v_group_id and player_id=v_actor;
 end if;
 v_sync:=private.ggc_sync_group_record(v_group_id);
 return jsonb_build_object('ok',true,'accepted',p_accept,'group_id',v_group_id)||v_sync;
end;
$function$;

-- Removing or leaving a group must invalidate any open invitation, so an old
-- Accept button cannot restore a membership that an admin has removed.
create or replace function private.ggc_revoke_removed_member_invitation()
returns trigger language plpgsql security definer set search_path to '' as $function$
begin
 update public.ggc_group_invitations_v2 set status='revoked',responded_at=now()
 where group_id=old.group_id and invited_player_id=old.player_id and status='pending';
 return old;
end;
$function$;
create trigger ggc_revoke_removed_member_invitation after delete on public.ggc_group_memberships
 for each row execute function private.ggc_revoke_removed_member_invitation();

create or replace function private.ggc_expire_group_invitations()
returns bigint language plpgsql security definer set search_path to '' as $function$
declare v_count bigint;
begin
 update public.ggc_group_invitations_v2 set status='expired',responded_at=null
 where status='pending' and created_at+interval '168 hours'<=clock_timestamp();
 get diagnostics v_count=row_count;
 return v_count;
end;
$function$;

revoke all on function private.ggc_revoke_removed_member_invitation() from public,anon,authenticated;
revoke all on function private.ggc_expire_group_invitations() from public,anon,authenticated;
grant execute on function private.ggc_expire_group_invitations() to service_role;
revoke all on function public.ggc_group_invite_player(text,text) from public,anon;
revoke all on function public.ggc_group_pending_invitations() from public,anon;
revoke all on function public.ggc_group_pending_invitations_with_expiry() from public,anon;
revoke all on function public.ggc_group_respond_invitation(uuid,boolean) from public,anon;
grant execute on function public.ggc_group_invite_player(text,text) to authenticated,service_role;
grant execute on function public.ggc_group_pending_invitations() to authenticated,service_role;
grant execute on function public.ggc_group_pending_invitations_with_expiry() to authenticated,service_role;
grant execute on function public.ggc_group_respond_invitation(uuid,boolean) to authenticated,service_role;

-- Existing unanswered invitations adopt the same policy without renewing the
-- deadline. Only live groups and saved golfers can receive membership.
do $backfill$
declare v_group_id text;
begin
 for v_group_id in
   with added as (
     insert into public.ggc_group_memberships(group_id,player_id,role)
     select i.group_id,i.invited_player_id,'member' from public.ggc_group_invitations_v2 i
     join public.ggc_records g on g.kind='societies' and g.record_id=i.group_id and not g.deleted
     join public.ggc_records p on p.kind='players' and p.record_id=i.invited_player_id and not p.deleted
     where i.status='pending'
     on conflict(group_id,player_id) do nothing returning group_id
   ) select distinct group_id from added
 loop perform private.ggc_sync_group_record(v_group_id); end loop;
end;
$backfill$;
select private.ggc_expire_group_invitations();
create extension if not exists pg_cron with schema pg_catalog;
select cron.schedule('ggc-expire-group-invitations','* * * * *','select private.ggc_expire_group_invitations();');
