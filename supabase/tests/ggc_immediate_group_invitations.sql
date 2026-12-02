-- Isolated database only. All fixtures and membership actions roll back.
begin;
create temp table invite_test_context as
 select '5630395f-6cea-4109-9bac-e8f4bae34dfd'::uuid actor_uid,
 'b3a16302-19ac-4efc-b780-1ba4e6bc39ba'::uuid guest_uid,
 null::text actor,null::text guest,null::uuid invitation;
grant select,update on invite_test_context to authenticated;
select set_config('request.jwt.claim.sub',actor_uid::text,true) from invite_test_context;
update invite_test_context set actor=public.ggc_group_my_player_id();
select set_config('request.jwt.claim.sub',guest_uid::text,true) from invite_test_context;
update invite_test_context set guest=public.ggc_group_my_player_id();
insert into public.ggc_records(kind,record_id,data,owner_id)
 select 'societies','qa-immediate-invite-20261202',jsonb_build_object('id','qa-immediate-invite-20261202','name','QA invite transaction','ownerId',actor,'members',jsonb_build_array(actor),'admins',jsonb_build_array(actor)),actor_uid from invite_test_context;
insert into public.ggc_group_memberships(group_id,player_id,role)
 select 'qa-immediate-invite-20261202',actor,'owner' from invite_test_context;

-- A non-admin cannot invite anyone; the invoker really has the app role.
set local role authenticated;
do $test$
declare c record;
begin
 select * into c from invite_test_context;
 begin
   perform public.ggc_group_invite_player('qa-immediate-invite-20261202',c.actor);
   raise exception 'TEST_FAILED: non-admin invited a player';
 exception when others then if sqlerrm<>'GGC_GROUP_INVITE_FORBIDDEN' then raise; end if; end;
end $test$;
select set_config('request.jwt.claim.sub',actor_uid::text,true) from invite_test_context;
do $test$
declare c record; r jsonb; again jsonb;
begin
 select * into c from invite_test_context;
 r:=public.ggc_group_invite_player('qa-immediate-invite-20261202',c.guest);
 if not (r->'group'->'members' ? c.guest) then raise exception 'TEST_FAILED: member not immediately visible'; end if;
 update invite_test_context set invitation=(r->>'invitation_id')::uuid;
 again:=public.ggc_group_invite_player('qa-immediate-invite-20261202',c.guest);
 if not (again->>'already_member')::boolean then raise exception 'TEST_FAILED: repeat invite not idempotent'; end if;
 begin
   perform public.ggc_group_respond_invitation((r->>'invitation_id')::uuid,false);
   raise exception 'TEST_FAILED: other person responded';
 exception when others then if sqlerrm<>'GGC_INVITATION_NOT_FOUND' then raise; end if; end;
end $test$;
select set_config('request.jwt.claim.sub',guest_uid::text,true) from invite_test_context;
do $test$
declare c record; r jsonb;
begin
 select * into c from invite_test_context;
 if not exists(select 1 from public.ggc_group_pending_invitations_with_expiry() where id=c.invitation and expires_at-created_at=interval '168 hours') then raise exception 'TEST_FAILED: seven-day prompt missing'; end if;
 r:=public.ggc_group_respond_invitation(c.invitation,true);
 if not (r->'group'->'members' ? c.guest) then raise exception 'TEST_FAILED: acceptance lost member'; end if;
 if exists(select 1 from public.ggc_group_pending_invitations() where id=c.invitation) then raise exception 'TEST_FAILED: accepted invite still visible'; end if;
end $test$;
reset role;
update public.ggc_group_invitations_v2 set status='pending',responded_at=null where id=(select invitation from invite_test_context);
set local role authenticated;
do $test$
declare c record; r jsonb;
begin
 select * into c from invite_test_context;
 r:=public.ggc_group_respond_invitation(c.invitation,false);
 if r->'group'->'members' ? c.guest then raise exception 'TEST_FAILED: decline did not remove member'; end if;
end $test$;
reset role;
-- Reinvite starts a fresh response window; an expired Decline is harmless.
select set_config('request.jwt.claim.sub',actor_uid::text,true) from invite_test_context;
set local role authenticated;
select public.ggc_group_invite_player('qa-immediate-invite-20261202',guest) from invite_test_context;
reset role;
update public.ggc_group_invitations_v2 set created_at=now()-interval '168 hours' where id=(select invitation from invite_test_context);
select set_config('request.jwt.claim.sub',guest_uid::text,true) from invite_test_context;
set local role authenticated;
do $test$
declare c record; r jsonb;
begin
 select * into c from invite_test_context;
 if exists(select 1 from public.ggc_group_pending_invitations() where id=c.invitation) then raise exception 'TEST_FAILED: expired invite visible'; end if;
 r:=public.ggc_group_respond_invitation(c.invitation,false);
 if r->>'expired'<>'true' then raise exception 'TEST_FAILED: late decline accepted'; end if;
end $test$;
reset role;
do $test$
declare c record;
begin
 select * into c from invite_test_context;
 if not exists(select 1 from public.ggc_group_memberships where group_id='qa-immediate-invite-20261202' and player_id=c.guest) then raise exception 'TEST_FAILED: expired decline removed member'; end if;
 if not exists(select 1 from public.ggc_records where kind='societies' and record_id='qa-immediate-invite-20261202' and data->'members' ? c.guest) then raise exception 'TEST_FAILED: reopening loses member'; end if;
end $test$;
-- Cron expiry leaves membership alone, and removal revokes pending invites.
update public.ggc_group_invitations_v2 set status='pending' where id=(select invitation from invite_test_context);
select private.ggc_expire_group_invitations();
do $test$ begin
 if (select status from public.ggc_group_invitations_v2 where id=(select invitation from invite_test_context))<>'expired' then raise exception 'TEST_FAILED: cron did not expire'; end if;
end $test$;
update public.ggc_group_invitations_v2 set status='pending',created_at=now() where id=(select invitation from invite_test_context);
select set_config('request.jwt.claim.sub',actor_uid::text,true) from invite_test_context;
set local role authenticated;
select public.ggc_group_remove_member('qa-immediate-invite-20261202',guest) from invite_test_context;
select set_config('request.jwt.claim.sub',guest_uid::text,true) from invite_test_context;
select public.ggc_group_respond_invitation(invitation,true) from invite_test_context;
reset role;
do $test$ begin
 if exists(select 1 from public.ggc_group_memberships where group_id='qa-immediate-invite-20261202' and player_id=(select guest from invite_test_context)) then raise exception 'TEST_FAILED: old Accept restored removed member'; end if;
end $test$;
select 'PASS: immediate membership, permission checks, accept, decline, seven-day expiry, cron, reopen, stale buttons' as result;
rollback;
