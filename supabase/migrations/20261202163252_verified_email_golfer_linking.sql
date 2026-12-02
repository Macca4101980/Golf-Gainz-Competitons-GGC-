-- Verified email is an ownership proof, never a caller-supplied identity key.
-- Installing this migration does not merge or edit existing golfers/results.
create table if not exists private.ggc_verified_email_state(user_id uuid primary key,email text not null,processed_at timestamptz not null default now());
create table if not exists private.ggc_retired_accounts(source_uid uuid primary key,target_uid uuid not null,merged_at timestamptz not null default now(),check(source_uid<>target_uid));
create table if not exists private.ggc_identity_reviews(
 id uuid primary key default gen_random_uuid(),source_player_id text not null,target_player_id text not null,
 requested_by uuid not null,reason text not null,group_ids text[] not null default '{}',
 status text not null default 'pending' check(status in('pending','complete')),created_at timestamptz not null default now(),
 unique(source_player_id,target_player_id)
);
create table if not exists private.ggc_account_merge_receipts(
 id uuid primary key default gen_random_uuid(),source_uid uuid not null,target_uid uuid not null,verified_email text not null,
 result jsonb not null,created_at timestamptz not null default now()
);
create table if not exists private.ggc_claim_token_uses(token_hash text primary key,user_id uuid not null,player_id text not null,used_at timestamptz not null default now());
alter table private.ggc_claim_token_uses enable row level security;
revoke all on private.ggc_claim_token_uses from public,anon,authenticated;
alter table private.ggc_verified_email_state enable row level security;
alter table private.ggc_retired_accounts enable row level security;
alter table private.ggc_identity_reviews enable row level security;
alter table private.ggc_account_merge_receipts enable row level security;
revoke all on private.ggc_verified_email_state,private.ggc_retired_accounts,private.ggc_identity_reviews,private.ggc_account_merge_receipts from public,anon,authenticated;
-- Established accounts retain exactly their existing IDs and handicaps at rollout.
insert into private.ggc_verified_email_state(user_id,email)
select id,lower(btrim(email)) from auth.users where deleted_at is null and email_confirmed_at is not null on conflict do nothing;

create or replace function private.ggc_try_verified_golfer_merge(p_old text,p_new text,p_actor uuid)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare r jsonb; v_reason text; groups text[]; old_hi jsonb; new_hi jsonb;
begin
 if p_old=p_new then return jsonb_build_object('merged',true); end if;
 select array_agg(distinct group_id) into groups from public.ggc_group_memberships where player_id in(p_old,p_new);
 begin
   select data->'hi' into old_hi from public.ggc_records where kind='players' and record_id=p_old;
   select data->'hi' into new_hi from public.ggc_records where kind='players' and record_id=p_new;
   -- An unsnapshotted historic handicap must be reviewed, not recalculated.
   if old_hi is distinct from new_hi and exists(select 1 from public.ggc_records
      where kind='cards' and not deleted and data->>'playerId'=p_old and nullif(data->>'handicapIndexUsed','') is null) then
     raise exception 'GGC_IDENTITY_HANDICAP_REVIEW_REQUIRED';
   end if;
   insert into private.ggc_registered_identity_merge_backups(backup_id,payload)
   values('verified-notifications:'||gen_random_uuid(),jsonb_build_object('oldId',p_old,'newId',p_new,
     'reads',(select jsonb_agg(to_jsonb(x)) from public.ggc_group_update_reads x where player_id in(p_old,p_new)),
     'votes',(select jsonb_agg(to_jsonb(x)) from public.ggc_group_update_votes x where player_id in(p_old,p_new)),
     'subscriptions',(select jsonb_agg(to_jsonb(x)) from public.ggc_push_subscriptions x where player_id in(p_old,p_new))));
   -- Preserve personal notification state in the same transaction as the merge.
   insert into public.ggc_group_update_reads(update_id,player_id,read_at,dismissed_at)
   select update_id,p_new,read_at,dismissed_at from public.ggc_group_update_reads where player_id=p_old
   on conflict(update_id,player_id) do update set read_at=least(public.ggc_group_update_reads.read_at,excluded.read_at),
      dismissed_at=coalesce(public.ggc_group_update_reads.dismissed_at,excluded.dismissed_at);
   delete from public.ggc_group_update_reads where player_id=p_old;
   insert into public.ggc_group_update_votes(update_id,player_id,option_id,updated_at)
   select update_id,p_new,option_id,updated_at from public.ggc_group_update_votes where player_id=p_old on conflict do nothing;
   delete from public.ggc_group_update_votes where player_id=p_old;
   update public.ggc_push_subscriptions set player_id=p_new,auth_user_id=(select (data->>'authUserId')::uuid
     from public.ggc_records where kind='players' and record_id=p_new),updated_at=now() where player_id=p_old;
   r:=private.ggc_merge_registered_identity(p_old,p_new,'verified-email:'||gen_random_uuid()::text);
   update public.ggc_group_updates set created_by_player_id=p_new where created_by_player_id=p_old;
   update private.ggc_identity_reviews set status='complete' where source_player_id=p_old and target_player_id=p_new;
   return r||jsonb_build_object('merged',true);
 exception when others then
   if sqlerrm not like 'GGC_IDENTITY_%' then raise; end if;
   v_reason:=sqlerrm;
 end;
 -- The subtransaction above rolled back every change, including notification
 -- state. Both cards and every result remain intact until the conflict is reviewed.
 insert into private.ggc_identity_reviews(source_player_id,target_player_id,requested_by,reason,group_ids)
 values(p_old,p_new,p_actor,v_reason,coalesce(groups,'{}'))
 on conflict(source_player_id,target_player_id) do update set status='pending',reason=excluded.reason,group_ids=excluded.group_ids;
 return jsonb_build_object('merged',false,'needsReview',true);
end;
$fn$;
revoke all on function private.ggc_try_verified_golfer_merge(text,text,uuid) from public,anon,authenticated;

create or replace function private.ggc_bind_verified_email(p_uid uuid,p_claim_token text default null)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare v_email text; v_target text; v_claim public.ggc_records%rowtype; r record; out jsonb; reviews integer:=0; v_created boolean:=false; v_previous_token text; v_used_player text;
begin
 if exists(select 1 from private.ggc_retired_accounts where source_uid=p_uid) then
   return jsonb_build_object('accountMerged',true);
 end if;
 select lower(btrim(email)) into v_email from auth.users where id=p_uid and deleted_at is null and email_confirmed_at is not null;
 if v_email is null then raise exception 'GGC_VERIFIED_EMAIL_REQUIRED'; end if;
 perform pg_advisory_xact_lock(hashtextextended(v_email,0));
 select p.record_id into v_target from public.ggc_records p where p.kind='players' and not p.deleted and p.data->>'authUserId'=p_uid::text
 order by (select count(*) from public.ggc_group_memberships m where m.player_id=p.record_id and m.role='owner') desc,
   (select count(*) from public.ggc_records c where c.kind='cards' and not c.deleted and c.data->>'playerId'=p.record_id) desc,p.updated_at desc limit 1;
 if p_claim_token is not null then
   if length(p_claim_token) not between 32 and 256 then raise exception 'GGC_INVITATION_INVALID'; end if;
   select player_id into v_used_player from private.ggc_claim_token_uses
    where token_hash=encode(sha256(convert_to(p_claim_token,'UTF8')),'hex') and user_id=p_uid and used_at>now()-interval '14 days';
   if v_used_player is not null then return jsonb_build_object('ok',true,'playerId',private.ggc_canonical_player_id(v_used_player)); end if;
   select * into v_claim from public.ggc_records where kind='players' and not deleted and data->>'claimToken'=p_claim_token for update;
   if not found or nullif(v_claim.data->>'authUserId','') is not null or not coalesce(v_claim.data->>'unclaimed'='true' or v_claim.data->>'placeholder'='true' or v_claim.data->>'guest'='true',false) then raise exception 'GGC_INVITATION_USED_OR_EXPIRED'; end if;
   if coalesce(nullif(v_claim.data->>'invitePreparedAt','')::timestamptz,nullif(v_claim.data->>'inviteSentAt','')::timestamptz,'epoch')<now()-interval '14 days' then raise exception 'GGC_INVITATION_USED_OR_EXPIRED'; end if;
   if nullif(lower(btrim(v_claim.data->>'email')),'') is not null and lower(btrim(v_claim.data->>'email'))<>v_email then raise exception 'GGC_INVITATION_EMAIL_MISMATCH'; end if;
 end if;
 if v_target is null then
   if v_claim.record_id is not null then v_target:=v_claim.record_id;
   else
     select p.record_id into v_target from public.ggc_records p where p.kind='players' and not p.deleted
      and nullif(p.data->>'authUserId','') is null and lower(btrim(p.data->>'email'))=v_email
      and (p.data->>'unclaimed'='true' or p.data->>'placeholder'='true' or p.data->>'guest'='true')
     order by (select count(*) from public.ggc_group_memberships m where m.player_id=p.record_id and m.role='owner') desc,
      (select count(*) from public.ggc_records c where c.kind='cards' and not c.deleted and c.data->>'playerId'=p.record_id) desc,p.updated_at limit 1 for update;
   end if;
   if v_target is not null then
     select data->>'claimToken' into v_previous_token from public.ggc_records where kind='players' and record_id=v_target;
     if v_previous_token is not null then
       insert into private.ggc_claim_token_uses(token_hash,user_id,player_id) values(encode(sha256(convert_to(v_previous_token,'UTF8')),'hex'),p_uid,v_target) on conflict do nothing;
     end if;
     update public.ggc_records set data=(data-'claimToken')||jsonb_build_object('authUserId',p_uid::text,'email',v_email,
       'emailVerified',true,'unclaimed',false,'placeholder',false,'guest',false,'membershipStatus','member','claimedAt',now(),'updatedAt',now()),
       version=version+1,updated_at=now() where kind='players' and record_id=v_target;
     v_created:=true;
   end if;
 end if;
 if v_target is not null then
   update public.ggc_records set data=data||jsonb_build_object('email',v_email,'emailVerified',true,'updatedAt',now()),version=version+1,updated_at=now()
   where kind='players' and record_id=v_target and (data->>'email' is distinct from v_email or data->>'emailVerified' is distinct from 'true');
   for r in select record_id,data->>'claimToken' as claim_token from public.ggc_records where kind='players' and not deleted and record_id<>v_target
      and (data->>'authUserId'=p_uid::text or (nullif(data->>'authUserId','') is null
       and (lower(btrim(data->>'email'))=v_email or record_id=v_claim.record_id)
       and (data->>'unclaimed'='true' or data->>'placeholder'='true' or data->>'guest'='true'))) order by record_id
   loop
     out:=private.ggc_try_verified_golfer_merge(r.record_id,v_target,p_uid);
     if out->>'needsReview'='true' then reviews:=reviews+1;
     elsif r.claim_token is not null then
       insert into private.ggc_claim_token_uses(token_hash,user_id,player_id) values(encode(sha256(convert_to(r.claim_token,'UTF8')),'hex'),p_uid,v_target) on conflict do nothing;
     end if;
   end loop;
   -- A claimed golfer retains their starting identity and Handicap Index.
   if v_created then
     insert into public.profiles(id,display_name,handicap_index,passkey_enabled)
     select p_uid,data->>'name',coalesce((data->>'hi')::numeric,0),false from public.ggc_records where kind='players' and record_id=v_target
     on conflict(id) do update set display_name=excluded.display_name,handicap_index=excluded.handicap_index,updated_at=now();
   end if;
 end if;
 insert into private.ggc_verified_email_state(user_id,email) values(p_uid,v_email)
 on conflict(user_id) do update set email=excluded.email,processed_at=now();
 return jsonb_build_object('ok',true,'playerId',v_target,'needsReview',reviews>0);
end;
$fn$;
revoke all on function private.ggc_bind_verified_email(uuid,text) from public,anon,authenticated;

create or replace function public.ggc_finish_verified_identity(p_claim_token text default null)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare v_email text;
begin
 if auth.uid() is null then raise exception 'GGC_SIGN_IN_REQUIRED'; end if;
 if exists(select 1 from private.ggc_retired_accounts where source_uid=auth.uid()) then return jsonb_build_object('accountMerged',true); end if;
 select lower(btrim(email)) into v_email from auth.users where id=auth.uid() and email_confirmed_at is not null and deleted_at is null;
 if v_email is null then raise exception 'GGC_VERIFIED_EMAIL_REQUIRED'; end if;
 if p_claim_token is null and exists(select 1 from private.ggc_verified_email_state where user_id=auth.uid() and email=v_email) then
   return jsonb_build_object('ok',true,'playerId',public.ggc_group_my_player_id());
 end if;
 return private.ggc_bind_verified_email(auth.uid(),p_claim_token);
end;
$fn$;
revoke all on function public.ggc_finish_verified_identity(text) from public,anon;
grant execute on function public.ggc_finish_verified_identity(text) to authenticated;

create or replace function private.ggc_on_verified_email()
returns trigger language plpgsql security definer set search_path='' as $fn$
begin
 if new.email_confirmed_at is not null then
   if tg_op='INSERT' then perform private.ggc_bind_verified_email(new.id,null);
   elsif old.email_confirmed_at is null or lower(btrim(new.email)) is distinct from lower(btrim(old.email)) then
     perform private.ggc_bind_verified_email(new.id,null);
   end if;
 end if;
 return new;
end;
$fn$;
revoke all on function private.ggc_on_verified_email() from public,anon,authenticated;
drop trigger if exists ggc_link_verified_email on auth.users;
create trigger ggc_link_verified_email after insert or update of email,email_confirmed_at on auth.users
 for each row execute function private.ggc_on_verified_email();

create or replace function public.ggc_prepare_golfer_signup_link(p_player_id text)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare p public.ggc_records%rowtype; token text;
begin
 if auth.uid() is null then raise exception 'GGC_SIGN_IN_REQUIRED'; end if;
 if not exists(select 1 from public.ggc_group_memberships target join public.ggc_group_memberships admin on admin.group_id=target.group_id
   join public.ggc_records actor on actor.kind='players' and actor.record_id=admin.player_id and not actor.deleted and actor.data->>'authUserId'=auth.uid()::text
   where target.player_id=p_player_id and admin.role in('owner','admin')) then raise exception 'GGC_GROUP_ADMIN_REQUIRED'; end if;
 select * into p from public.ggc_records where kind='players' and record_id=p_player_id and not deleted for update;
 if p.record_id is null or nullif(p.data->>'authUserId','') is not null or not coalesce(p.data->>'unclaimed'='true' or p.data->>'placeholder'='true' or p.data->>'guest'='true',false) then raise exception 'GGC_GOLFER_ALREADY_LINKED'; end if;
 token:=replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','');
 update public.ggc_records set data=data||jsonb_build_object('claimToken',token,'invitePreparedAt',now(),
   'membershipStatus','invite-prepared','updatedAt',now()),version=version+1,updated_at=now()
 where kind='players' and record_id=p_player_id returning * into p;
 return jsonb_build_object('ok',true,'token',token,'player',p.data);
end;
$fn$;
revoke all on function public.ggc_prepare_golfer_signup_link(text) from public,anon;
grant execute on function public.ggc_prepare_golfer_signup_link(text) to authenticated;

-- Email protection is optional; if provided, it is matched only to a verified
-- account, and its already-established golfer identity is retained.
create or replace function public.ggc_link_group_golfer_email(p_group_id text,p_player_id text)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare uid uuid; v_email text; p jsonb; result jsonb;
begin
 if auth.uid() is null then raise exception 'GGC_SIGN_IN_REQUIRED'; end if;
 if not exists(select 1 from public.ggc_group_memberships m join public.ggc_records a on a.kind='players' and a.record_id=m.player_id and not a.deleted
   where m.group_id=p_group_id and m.role in('owner','admin') and a.data->>'authUserId'=auth.uid()::text) then raise exception 'GGC_GROUP_ADMIN_REQUIRED'; end if;
 if not exists(select 1 from public.ggc_group_memberships where group_id=p_group_id and player_id=p_player_id) then raise exception 'GGC_GROUP_MEMBER_REQUIRED'; end if;
 select data into p from public.ggc_records where kind='players' and record_id=p_player_id and not deleted;
 if nullif(p->>'authUserId','') is not null then return jsonb_build_object('ok',true); end if;
 v_email:=nullif(lower(btrim(p->>'email')),'');
 if v_email is null then return jsonb_build_object('ok',true); end if;
 select id into uid from auth.users where deleted_at is null and email_confirmed_at is not null and lower(btrim(email))=v_email;
 if uid is null then return jsonb_build_object('ok',true); end if;
 result:=private.ggc_bind_verified_email(uid,null);
 return result||private.ggc_sync_group_record(p_group_id);
end;
$fn$;
revoke all on function public.ggc_link_group_golfer_email(text,text) from public,anon;
grant execute on function public.ggc_link_group_golfer_email(text,text) to authenticated;

-- Both source and destination sessions are verified by the Edge Function.
-- This RPC is deliberately unavailable to browser users and anonymous callers.
create or replace function public.ggc_merge_verified_accounts(p_source_uid uuid,p_target_uid uuid,p_verified_email text)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare target text; r record; v_result jsonb; pending integer:=0; receipt uuid; source_snapshot jsonb; review_data jsonb:='[]'::jsonb;
begin
 if p_source_uid=p_target_uid then raise exception 'GGC_ACCOUNTS_ALREADY_SAME'; end if;
 if not exists(select 1 from auth.users where id=p_source_uid and deleted_at is null and email_confirmed_at is not null)
 or not exists(select 1 from auth.users where id=p_target_uid and deleted_at is null and email_confirmed_at is not null and lower(btrim(email))=lower(btrim(p_verified_email))) then raise exception 'GGC_VERIFIED_ACCOUNTS_REQUIRED'; end if;
 perform pg_advisory_xact_lock(hashtextextended(least(p_source_uid::text,p_target_uid::text),1));
 perform pg_advisory_xact_lock(hashtextextended(greatest(p_source_uid::text,p_target_uid::text),1));
 if exists(select 1 from private.ggc_retired_accounts where source_uid=p_target_uid) then raise exception 'GGC_TARGET_ACCOUNT_RETIRED'; end if;
 if exists(select 1 from private.ggc_retired_accounts where source_uid=p_source_uid and target_uid<>p_target_uid) then raise exception 'GGC_SOURCE_ACCOUNT_RETIRED'; end if;
 if exists(select 1 from private.ggc_retired_accounts where source_uid=p_source_uid and target_uid=p_target_uid) then return jsonb_build_object('ok',true,'complete',true); end if;
 select jsonb_agg(to_jsonb(p)) into source_snapshot from public.ggc_records p where p.kind='players' and not p.deleted and p.data->>'authUserId' in(p_source_uid::text,p_target_uid::text);
 select record_id into target from public.ggc_records where kind='players' and not deleted and data->>'authUserId'=p_target_uid::text
 order by (select count(*) from public.ggc_group_memberships m where m.player_id=record_id and m.role='owner') desc,updated_at desc limit 1;
 if target is null then
   select record_id into target from public.ggc_records where kind='players' and not deleted and data->>'authUserId'=p_source_uid::text order by updated_at desc limit 1 for update;
   if target is not null then
     update public.ggc_records set data=data||jsonb_build_object('authUserId',p_target_uid::text,'email',lower(btrim(p_verified_email)),
       'emailVerified',true,'updatedAt',now()),version=version+1,updated_at=now() where kind='players' and record_id=target;
   end if;
 end if;
 if target is null then raise exception 'GGC_GOLFER_IDENTITY_REQUIRED'; end if;
 insert into private.ggc_account_merge_receipts(source_uid,target_uid,verified_email,result)
 values(p_source_uid,p_target_uid,lower(btrim(p_verified_email)),jsonb_build_object('status','started','profiles',source_snapshot,
  'preferences',(select jsonb_agg(to_jsonb(a)) from public.ggc_records a where a.kind='appFields' and a.data->>'userId'=p_source_uid::text))) returning id into receipt;
 begin
  for r in select record_id from public.ggc_records where kind='players' and not deleted and record_id<>target and data->>'authUserId' in(p_source_uid::text,p_target_uid::text) order by record_id
  loop
    v_result:=private.ggc_try_verified_golfer_merge(r.record_id,target,p_target_uid);
    if v_result->>'needsReview'='true' then
      pending:=pending+1;
      review_data:=review_data||coalesce((select jsonb_agg(to_jsonb(x)) from private.ggc_identity_reviews x where source_player_id=r.record_id and target_player_id=target),'[]'::jsonb);
    end if;
  end loop;
  -- Combining two logins is atomic even when one login has several legacy
  -- golfer IDs: a conflict rolls back every profile move in this attempt.
  if pending>0 then raise exception 'GGC_ACCOUNT_REVIEW_PENDING'; end if;
 exception when others then
  if sqlerrm<>'GGC_ACCOUNT_REVIEW_PENDING' then raise; end if;
 end;
 if pending>0 then
   for r in select value from jsonb_array_elements(review_data) loop
     insert into private.ggc_identity_reviews(source_player_id,target_player_id,requested_by,reason,group_ids)
     values(r.value->>'source_player_id',r.value->>'target_player_id',p_target_uid,r.value->>'reason',
       array(select jsonb_array_elements_text(r.value->'group_ids')))
     on conflict(source_player_id,target_player_id) do update set status='pending',reason=excluded.reason,group_ids=excluded.group_ids;
   end loop;
 end if;
 if pending=0 then
   -- Destination preferences take precedence; keep source preferences in the
   -- receipt, and copy fields absent from the surviving account.
   for r in select * from public.ggc_records where kind='appFields' and data->>'scope'='user'
    and owner_id=p_source_uid and record_id like 'user:'||p_source_uid::text||':%' and not deleted
   loop
    insert into public.ggc_records(kind,record_id,data,owner_id)
    values('appFields',replace(r.record_id,'user:'||p_source_uid::text||':','user:'||p_target_uid::text||':'),
     r.data||jsonb_build_object('id',replace(r.record_id,'user:'||p_source_uid::text||':','user:'||p_target_uid::text||':'),'userId',p_target_uid::text),p_target_uid)
    on conflict(kind,record_id) do nothing;
   end loop;
   update private.ggc_retired_accounts set target_uid=p_target_uid where target_uid=p_source_uid;
   insert into private.ggc_retired_accounts(source_uid,target_uid) values(p_source_uid,p_target_uid);
   insert into public.profiles(id,display_name,handicap_index,passkey_enabled)
   select p_target_uid,data->>'name',coalesce((data->>'hi')::numeric,0),false from public.ggc_records where kind='players' and record_id=target
   on conflict(id) do update set handicap_index=excluded.handicap_index,updated_at=now();
 end if;
 v_result:=jsonb_build_object('ok',true,'complete',pending=0,'needsReview',pending>0,'playerId',target);
 update private.ggc_account_merge_receipts set result=private.ggc_account_merge_receipts.result||v_result where id=receipt;
 return v_result;
end;
$fn$;
revoke all on function public.ggc_merge_verified_accounts(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.ggc_merge_verified_accounts(uuid,uuid,text) to service_role;

create or replace function public.ggc_identity_merge_reviews()
returns jsonb language sql stable security definer set search_path='' as $fn$
 select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'sourceName',s.data->>'name','targetName',t.data->>'name',
 'reason',case when r.reason like '%CARD_CONFLICT%' then 'Two cards exist for the same competition.' when r.reason like '%HANDICAP%' or r.reason like '%KEY_CONFLICT%' then 'Historic handicap or payment records need checking.' else 'The profiles need an identity review.' end,
 'sourcePlayerId',r.source_player_id,'targetPlayerId',r.target_player_id,'requiresEmailVerification',nullif(s.data->>'authUserId','') is not null,
 'cards',(select jsonb_agg(jsonb_build_object('id',c.record_id,'playerId',c.data->>'playerId','competition',comp.data->>'name','submitted',c.data->'submitted','gross',c.data->'gross'))
   from public.ggc_records c join public.ggc_records comp on comp.kind='comps' and comp.record_id=c.data->>'compId' and not comp.deleted
   where c.kind='cards' and not c.deleted and c.data->>'playerId' in(r.source_player_id,r.target_player_id)
   and exists(select 1 from public.ggc_records other where other.kind='cards' and not other.deleted and other.data->>'compId'=c.data->>'compId'
      and other.data->>'playerId' in(r.source_player_id,r.target_player_id) and other.record_id<>c.record_id)
   and (r.requested_by=auth.uid() or s.data->>'authUserId'=auth.uid()::text or t.data->>'authUserId'=auth.uid()::text or private.ggc_updates_group_admin(comp.data->>'societyId'))))), '[]'::jsonb)
 from private.ggc_identity_reviews r join public.ggc_records s on s.kind='players' and s.record_id=r.source_player_id
 join public.ggc_records t on t.kind='players' and t.record_id=r.target_player_id
 where auth.uid() is not null and r.status='pending' and (r.requested_by=auth.uid() or s.data->>'authUserId'=auth.uid()::text or t.data->>'authUserId'=auth.uid()::text
 or exists(select 1 from unnest(r.group_ids) g where private.ggc_updates_group_admin(g)));
$fn$;
revoke all on function public.ggc_identity_merge_reviews() from public,anon;
grant execute on function public.ggc_identity_merge_reviews() to authenticated;

-- Old source tokens cannot recreate golfer profiles after an account merge.
create or replace function private.ggc_guard_retired_account_writes()
returns trigger language plpgsql security definer set search_path='' as $fn$
begin
 if current_setting('role',true)='authenticated' and exists(select 1 from private.ggc_retired_accounts where source_uid=auth.uid()) then
   raise exception 'GGC_ACCOUNT_MERGED_SIGN_IN_REQUIRED';
 end if;
 return new;
end;
$fn$;
revoke all on function private.ggc_guard_retired_account_writes() from public,anon,authenticated;
drop trigger if exists ggc_guard_retired_account_writes on public.ggc_records;
create trigger ggc_guard_retired_account_writes before insert or update on public.ggc_records for each row execute function private.ggc_guard_retired_account_writes();

create or replace function public.ggc_create_golfer_profile(p_name text,p_hi numeric,p_claim_token text default null)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare r jsonb; id text; email text;
begin
 if auth.uid() is null then raise exception 'GGC_SIGN_IN_REQUIRED'; end if;
 if length(btrim(coalesce(p_name,''))) not between 1 and 120 or p_hi is null or p_hi < -10 or p_hi>54 then raise exception 'GGC_INVALID_GOLFER_DETAILS'; end if;
 r:=private.ggc_bind_verified_email(auth.uid(),p_claim_token);
 if r->>'accountMerged'='true' then raise exception 'GGC_ACCOUNT_MERGED_SIGN_IN_REQUIRED'; end if;
 id:=r->>'playerId';
 if id is null then
   id:=auth.uid()::text;
   select lower(btrim(u.email)) into email from auth.users u where u.id=auth.uid() and email_confirmed_at is not null;
   insert into public.ggc_records(kind,record_id,data,owner_id) values('players',id,
    jsonb_build_object('id',id,'authUserId',auth.uid()::text,'email',email,'emailVerified',true,'name',btrim(p_name),'hi',p_hi,
      'unclaimed',false,'placeholder',false,'guest',false,'membershipStatus','member','createdAt',now(),'updatedAt',now()),auth.uid());
   insert into public.profiles(id,display_name,handicap_index,passkey_enabled) values(auth.uid(),btrim(p_name),p_hi,false)
   on conflict(id) do update set display_name=excluded.display_name,handicap_index=excluded.handicap_index,updated_at=now();
 end if;
 return jsonb_build_object('ok',true,'playerId',id);
end;
$fn$;
revoke all on function public.ggc_create_golfer_profile(text,numeric,text) from public,anon;
grant execute on function public.ggc_create_golfer_profile(text,numeric,text) to authenticated;

-- A cached older client may still try to insert the auth UUID after a stable
-- placeholder has been claimed. Keep that UUID as a retired alias, not a second
-- active golfer. No name/email inference is made here.
create or replace function private.ggc_guard_duplicate_auth_golfer()
returns trigger language plpgsql security definer set search_path='' as $fn$
declare stable_id text;
begin
 if new.kind='players' and not new.deleted and nullif(new.data->>'authUserId','') is not null then
   select record_id into stable_id from public.ggc_records where kind='players' and not deleted
    and record_id<>new.record_id and data->>'authUserId'=new.data->>'authUserId'
    order by updated_at desc limit 1;
   if stable_id is not null then
     new.data:=new.data||jsonb_build_object('mergedInto',stable_id,'authUserId',null,'claimToken',null);
     new.deleted:=true;
   end if;
 end if;
 return new;
end;
$fn$;
revoke all on function private.ggc_guard_duplicate_auth_golfer() from public,anon,authenticated;
drop trigger if exists ggc_guard_duplicate_auth_golfer on public.ggc_records;
create trigger ggc_guard_duplicate_auth_golfer before insert on public.ggc_records for each row execute function private.ggc_guard_duplicate_auth_golfer();

create or replace function public.ggc_mark_golfer_signup_link_shared(p_player_id text,p_token text)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare player jsonb;
begin
 if auth.uid() is null then raise exception 'GGC_SIGN_IN_REQUIRED'; end if;
 if not exists(select 1 from public.ggc_group_memberships target join public.ggc_group_memberships admin on admin.group_id=target.group_id
   join public.ggc_records actor on actor.kind='players' and actor.record_id=admin.player_id and not actor.deleted and actor.data->>'authUserId'=auth.uid()::text
   where target.player_id=p_player_id and admin.role in('owner','admin')) then raise exception 'GGC_GROUP_ADMIN_REQUIRED'; end if;
 update public.ggc_records set data=data||jsonb_build_object('inviteSentAt',now(),'membershipStatus','invite-sent','updatedAt',now()),version=version+1,updated_at=now()
 where kind='players' and record_id=p_player_id and not deleted and data->>'claimToken'=p_token and length(p_token)>=32 returning data into player;
 if player is null then raise exception 'GGC_INVITATION_USED_OR_EXPIRED'; end if;
 return jsonb_build_object('ok',true,'player',player);
end;
$fn$;
revoke all on function public.ggc_mark_golfer_signup_link_shared(text,text) from public,anon;
grant execute on function public.ggc_mark_golfer_signup_link_shared(text,text) to authenticated;

create or replace function public.ggc_retry_identity_merge_review(p_review_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare review private.ggc_identity_reviews%rowtype; source_auth text; target_auth text;
begin
 if auth.uid() is null then raise exception 'GGC_SIGN_IN_REQUIRED'; end if;
 select * into review from private.ggc_identity_reviews where id=p_review_id and status='pending' for update;
 if not found then raise exception 'GGC_IDENTITY_REVIEW_NOT_FOUND'; end if;
 select data->>'authUserId' into source_auth from public.ggc_records where kind='players' and record_id=review.source_player_id;
 select data->>'authUserId' into target_auth from public.ggc_records where kind='players' and record_id=review.target_player_id;
 if not coalesce(target_auth=auth.uid()::text and review.requested_by=auth.uid(),false) and
    (cardinality(review.group_ids)=0 or exists(select 1 from unnest(review.group_ids) g where not private.ggc_updates_group_admin(g))) then
   raise exception 'GGC_IDENTITY_REVIEW_FORBIDDEN';
 end if;
 if nullif(source_auth,'') is not null and source_auth is distinct from target_auth then
   return jsonb_build_object('needsEmailVerification',true);
 end if;
 return private.ggc_try_verified_golfer_merge(review.source_player_id,review.target_player_id,review.requested_by);
end;
$fn$;
revoke all on function public.ggc_retry_identity_merge_review(uuid) from public,anon;
grant execute on function public.ggc_retry_identity_merge_review(uuid) to authenticated;
CREATE OR REPLACE FUNCTION private.ggc_record_access(p_kind text, p_data jsonb, p_owner uuid, p_write boolean DEFAULT false)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare uid text; sid text; actor text; society jsonb; member boolean; admin boolean; own boolean; myplayerids text[];
begin
 uid:=auth.uid()::text;
 if uid is null or exists(select 1 from private.ggc_retired_accounts where source_uid=auth.uid()) then return false; end if;
 own:=p_owner::text=uid or (p_kind<>'appFields' and exists(select 1 from private.ggc_retired_accounts where source_uid=p_owner and target_uid=auth.uid()));
 if p_kind='appFields' then
  if p_data->>'scope'='user' then
   return p_data->>'userId'=uid and own;
  end if;
  if p_data->>'scope'<>'society' then return false; end if;
  sid:=p_data->>'societyId';
  if sid is null then return false; end if;
  select data into society from public.ggc_records where kind='societies' and record_id=sid and not deleted;
  if society is null then return false; end if;
  select coalesce(array_agg(record_id),array[]::text[]) into myplayerids from public.ggc_records
   where kind='players' and not deleted and (data->>'authUserId'=uid or record_id=uid);
  member:=coalesce(society->'members' ?| myplayerids,false) or coalesce(society->'members' ? uid,false);
  admin:=coalesce(society->'admins' ?| myplayerids,false) or coalesce(society->'admins' ? uid,false) or society->>'ownerId'=uid or society->>'ownerId'=any(myplayerids);
  return case when p_write then admin else member or admin end;
 end if;
 select coalesce(array_agg(record_id),array[]::text[]) into myplayerids from public.ggc_records
  where kind='players' and not deleted and (data->>'authUserId'=uid or record_id=uid);
 if p_kind='courses' then return not p_write or own; end if;
 if p_kind='players' then
  if p_data->>'authUserId'=uid or p_data->>'id'=uid then return true; end if;
  if p_write then
   if nullif(p_data->>'authUserId','') is not null then return false; end if;
   if exists (
    select 1 from public.ggc_records s where s.kind='societies' and not s.deleted
    and s.data->'members' ? (p_data->>'id')
    and (s.data->'admins' ?| myplayerids or s.data->'admins' ? uid
         or s.data->>'ownerId'=uid or s.data->>'ownerId'=any(myplayerids))
   ) then return true; end if;
   return own and (p_data->>'createdBy'=uid or p_data->>'createdBy'=any(myplayerids))
    and (coalesce(p_data->>'unclaimed','false')='true' or coalesce(p_data->>'placeholder','false')='true' or coalesce(p_data->>'guest','false')='true')
    and exists (select 1 from public.ggc_records s where s.kind='societies' and not s.deleted
     and (s.data->'admins' ?| myplayerids or s.data->'admins' ? uid or s.data->>'ownerId'=uid or s.data->>'ownerId'=any(myplayerids)));
  end if;
  return exists (select 1 from public.ggc_records s where s.kind='societies' and not s.deleted
   and s.data->'members' ? (p_data->>'id')
   and (s.data->'members' ?| myplayerids or s.data->'admins' ?| myplayerids or s.data->'members' ? uid or s.data->'admins' ? uid or s.data->>'ownerId'=uid));
 end if;
 sid:=case when p_kind='societies' then p_data->>'id' else p_data->>'societyId' end;
 if sid is null then return own and p_kind<>'cards'; end if;
 if p_kind='societies' then society:=p_data;
 else select data into society from public.ggc_records where kind='societies' and record_id=sid and not deleted; end if;
 if society is null then return false; end if;
 member:=coalesce(society->'members' ?| myplayerids,false) or coalesce(society->'members' ? uid,false);
 admin:=coalesce(society->'admins' ?| myplayerids,false) or coalesce(society->'admins' ? uid,false) or society->>'ownerId'=uid or society->>'ownerId'=any(myplayerids);
 if p_kind='audit' then
  actor:=p_data->>'editedById';
  if p_write then return admin or (member and (actor=uid or actor=any(myplayerids))); end if;
  return member or admin;
 end if;
 if p_kind='cards' then
  actor:=p_data->>'playerId';
  if p_write then return admin or (member and (actor=uid or actor=any(myplayerids) or exists (
   select 1 from public.ggc_records comp where comp.kind='comps' and not comp.deleted and comp.record_id=p_data->>'compId' and comp.data->>'societyId'=sid
   and exists (select 1 from jsonb_array_elements(case when jsonb_typeof(comp.data->'roundGroups')='array' then comp.data->'roundGroups' else '[]'::jsonb end) grp
    where (grp->'playerIds') ? actor and ((grp->'playerIds') ? uid or (grp->'playerIds') ?| myplayerids))))); end if;
  return member or admin or actor=uid or actor=any(myplayerids);
 end if;
 if p_write then return admin; end if;
 return member or admin;
end $function$;

-- Retain access to personally owned courses and other records whose immutable
-- owner_id remains the retired login. User settings are copied separately.
create or replace function private.ggc_read_merged_owner(p_owner uuid)
returns boolean language sql stable security definer set search_path='' as $fn$
 select auth.uid() is not null and exists(select 1 from private.ggc_retired_accounts where source_uid=p_owner and target_uid=auth.uid())
 and not exists(select 1 from private.ggc_retired_accounts where source_uid=auth.uid());
$fn$;
revoke all on function private.ggc_read_merged_owner(uuid) from public,anon;
grant execute on function private.ggc_read_merged_owner(uuid) to authenticated;
drop policy if exists ggc_records_merged_owner_select on public.ggc_records;
create policy ggc_records_merged_owner_select on public.ggc_records for select to authenticated
 using(kind<>'appFields' and (select private.ggc_read_merged_owner(owner_id)));
