-- Explicit, audited identity repair. Names/emails are never used as merge keys.
create table if not exists private.ggc_registered_identity_merge_backups(
 backup_id text primary key,payload jsonb not null,created_at timestamptz not null default now()
);
alter table private.ggc_registered_identity_merge_backups enable row level security;
revoke all on private.ggc_registered_identity_merge_backups from public,anon,authenticated;
create or replace function private.ggc_remap_identity_json(p_value jsonb,p_links jsonb)
returns jsonb language plpgsql immutable set search_path='' as $fn$
declare result jsonb; item record; mapped_key text; mapped jsonb; dedup boolean;
begin
 case jsonb_typeof(p_value)
 when 'string' then return coalesce(p_links->(p_value#>>'{}'),p_value);
 when 'array' then
   result:='[]'::jsonb;
   select exists(select 1 from jsonb_array_elements(p_value) v where jsonb_typeof(v)='string' and p_links ? (v#>>'{}')) into dedup;
   for item in select value from jsonb_array_elements(p_value) loop
     mapped:=private.ggc_remap_identity_json(item.value,p_links);
     if not dedup or jsonb_typeof(mapped)<>'string' or not result @> jsonb_build_array(mapped) then
       result:=result||jsonb_build_array(mapped);
     end if;
   end loop;
   return result;
 when 'object' then
   result:='{}'::jsonb;
   for item in select key,value from jsonb_each(p_value) loop
     mapped_key:=coalesce(p_links->>item.key,item.key);
     mapped:=private.ggc_remap_identity_json(item.value,p_links);
     if result ? mapped_key and result->mapped_key is distinct from mapped then
       raise exception 'GGC_IDENTITY_KEY_CONFLICT: %',mapped_key;
     end if;
     result:=result||jsonb_build_object(mapped_key,mapped);
   end loop;
   return result;
 else return p_value;
 end case;
end;
$fn$;
revoke all on function private.ggc_remap_identity_json(jsonb,jsonb) from public,anon,authenticated;

-- Only migrations/service administrators can run an identity merge.
create or replace function private.ggc_merge_registered_identity(p_old text,p_new text,p_backup text)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare src public.ggc_records%rowtype; dst public.ggc_records%rowtype;
 links jsonb:=jsonb_build_object(p_old,p_new); r record; next_data jsonb;
 affected_groups text[]; v_group_id text; v_collection text; card_count bigint; card_hash text; legacy jsonb; player jsonb;
begin
 if p_old=p_new then raise exception 'GGC_IDENTITY_SAME'; end if;
 select * into src from public.ggc_records where kind='players' and record_id=p_old for update;
 select * into dst from public.ggc_records where kind='players' and record_id=p_new and not deleted for update;
 if src.record_id is null or dst.record_id is null then raise exception 'GGC_IDENTITY_PROFILE_MISSING'; end if;
 if not exists(select 1 from auth.users where id::text=dst.data->>'authUserId' and deleted_at is null) then
   raise exception 'GGC_IDENTITY_REGISTERED_TARGET_REQUIRED';
 end if;
 if nullif(src.data->>'mergedInto','') is not null and src.data->>'mergedInto'<>p_new then
   raise exception 'GGC_IDENTITY_ALREADY_MERGED_ELSEWHERE';
 end if;
 if src.data->>'mergedInto'=p_new and src.deleted then return jsonb_build_object('already_merged',true); end if;
 if exists(select 1 from public.ggc_records a join public.ggc_records b
   on b.kind='cards' and not b.deleted and b.data->>'playerId'=p_new and b.data->>'compId'=a.data->>'compId'
   where a.kind='cards' and not a.deleted and a.data->>'playerId'=p_old) then
   raise exception 'GGC_IDENTITY_CARD_CONFLICT_REVIEW_REQUIRED';
 end if;
 -- Snapshot scores separately so an assertion catches any score change.
 select count(*),md5(coalesce(string_agg((private.ggc_remap_identity_json(data,links)-'playerId')::text,'|' order by record_id),''))
 into card_count,card_hash from public.ggc_records where kind='cards' and not deleted and data->>'playerId' in(p_old,p_new);
 select array_agg(distinct group_id) into affected_groups from public.ggc_group_memberships where player_id in(p_old,p_new);
 insert into private.ggc_registered_identity_merge_backups(backup_id,payload)
 select p_backup,jsonb_build_object('oldId',p_old,'newId',p_new,
   'records',(select jsonb_agg(to_jsonb(x)) from public.ggc_records x where x.data::text like '%'||p_old||'%' or (x.kind='players' and x.record_id=p_new)),
   'memberships',(select jsonb_agg(to_jsonb(x)) from public.ggc_group_memberships x where player_id in(p_old,p_new)),
   'invitations',(select jsonb_agg(to_jsonb(x)) from public.ggc_group_invitations_v2 x where invited_player_id in(p_old,p_new)),
   'cardCount',card_count,'cardHash',card_hash,'legacyState',(select payload from public.ggc_state where id='main'));


 -- Move role/membership, keeping the strongest role and original join date.
 insert into public.ggc_group_memberships(group_id,player_id,role,joined_at,updated_at)
 select group_id,p_new,role,joined_at,now() from public.ggc_group_memberships where player_id=p_old
 on conflict(group_id,player_id) do update set
 role=case when public.ggc_group_memberships.role='owner' or excluded.role='owner' then 'owner'
           when public.ggc_group_memberships.role='admin' or excluded.role='admin' then 'admin' else 'member' end,
 joined_at=least(public.ggc_group_memberships.joined_at,excluded.joined_at),updated_at=now();
 -- Remap invitations before deleting old memberships, whose delete trigger
 -- invalidates pending invitations. Preserve separate historic decisions.
 update public.ggc_group_invitations_v2 i set invited_player_id=p_new
 where invited_player_id=p_old and not exists(select 1 from public.ggc_group_invitations_v2 n where n.group_id=i.group_id and n.invited_player_id=p_new);
 update public.ggc_group_invitations_v2 set status='revoked',responded_at=now() where invited_player_id=p_old and status='pending';
 update public.ggc_group_invitations_v2 set invited_by_player_id=p_new where invited_by_player_id=p_old;
 delete from public.ggc_group_memberships where player_id=p_old;

 for r in select * from public.ggc_records where not deleted
   and kind in('societies','comps','cards','leagues','societyInvites','appFields') and data::text like '%'||p_old||'%' for update
 loop
   next_data:=private.ggc_remap_identity_json(r.data,links);
   if next_data is distinct from r.data then
     update public.ggc_records set data=next_data,version=version+1,updated_at=now() where kind=r.kind and record_id=r.record_id;
   end if;
 end loop;
 -- Retain audit history as entered. The alias below makes its subject traceable.
 update public.ggc_group_updates set target_player_id=p_new where target_player_id=p_old;
 -- No reads, votes or subscriptions exist under these retired identities.
 if exists(select 1 from public.ggc_group_update_reads where player_id=p_old)
   or exists(select 1 from public.ggc_group_update_votes where player_id=p_old)
   or exists(select 1 from public.ggc_push_subscriptions where player_id=p_old) then
   raise exception 'GGC_IDENTITY_NOTIFICATION_STATE_REVIEW_REQUIRED';
 end if;
 update public.ggc_records set data=data||jsonb_build_object('mergedInto',p_new,'mergedAt',now(),
   'authUserId',null,'claimToken',null,'updatedAt',now()),deleted=true,version=version+1,updated_at=now()
 where kind='players' and record_id=p_old;
 foreach v_group_id in array coalesce(affected_groups,array[]::text[]) loop
   perform private.ggc_sync_group_record(v_group_id);
 end loop;
 -- Publish the explicit alias to every existing account's field-sync snapshot.
 insert into public.ggc_records(kind,record_id,data,owner_id)
 select 'appFields','user:'||u.id||':identityLink:'||p_old,
   jsonb_build_object('id','user:'||u.id||':identityLink:'||p_old,'scope','user','userId',u.id::text,'field','identityLink','subjectId',p_old,'value',p_new),u.id
 from auth.users u where u.deleted_at is null and not coalesce(u.is_anonymous,false)
 on conflict(kind,record_id) do update set data=excluded.data,version=public.ggc_records.version+1,updated_at=now();

 select payload into legacy from public.ggc_state where id='main' for update;
 if legacy is not null then
   -- Do not map player record IDs in-place: keep a retired alias and the full
   -- registered profile, including its own current Handicap Index.
   next_data:=private.ggc_remap_identity_json(legacy-'players'-'audit',links);
   select coalesce(jsonb_agg(case when p->>'id'=p_old then p||jsonb_build_object('mergedInto',p_new,'authUserId',null,'claimToken',null)
     else p end order by ord),'[]'::jsonb) into player
   from jsonb_array_elements(coalesce(legacy->'players','[]'::jsonb)) with ordinality arr(p,ord);
   if not player @> jsonb_build_array(jsonb_build_object('id',p_new)) then player:=player||jsonb_build_array(dst.data); end if;
   next_data:=next_data||jsonb_build_object('players',player,'audit',coalesce(legacy->'audit','[]'::jsonb),
      'identityLinks',coalesce(next_data->'identityLinks','{}'::jsonb)||links);
   -- The legacy anti-stale guard requires a fresh edit stamp when identity
   -- references in submitted cards or locked handicap maps are migrated.
   foreach v_collection in array array['cards','leagues'] loop
     if jsonb_typeof(next_data->v_collection)='array' then
       next_data:=jsonb_set(next_data,array[v_collection],coalesce((
         select jsonb_agg(case when c is distinct from (
           select o from jsonb_array_elements(coalesce(legacy->v_collection,'[]'::jsonb)) o where o->>'id'=c->>'id' limit 1)
           then c||jsonb_build_object('updatedAt',now()) else c end order by ord)
         from jsonb_array_elements(next_data->v_collection) with ordinality arr(c,ord)
       ),'[]'::jsonb));
     end if;
   end loop;
   update public.ggc_state set payload=next_data,updated_at=now() where id='main';
 end if;
 if (select count(*) from public.ggc_records where kind='cards' and not deleted and data->>'playerId' in(p_old,p_new))<>card_count
 or (select md5(coalesce(string_agg((data-'playerId')::text,'|' order by record_id),'')) from public.ggc_records where kind='cards' and not deleted and data->>'playerId' in(p_old,p_new))<>card_hash then
   raise exception 'GGC_IDENTITY_SCORE_INVARIANT_FAILED';
 end if;
 return jsonb_build_object('oldId',p_old,'newId',p_new,'cardsPreserved',card_count);
end;
$fn$;
revoke all on function private.ggc_merge_registered_identity(text,text,text) from public,anon,authenticated;
grant execute on function private.ggc_merge_registered_identity(text,text,text) to service_role;

-- Stale devices cannot undo an explicit merge or reintroduce an alias into
-- current competition/team/handicap/payment records. Existing RLS still runs.
create or replace function private.ggc_guard_merged_identity()
returns trigger language plpgsql security definer set search_path='' as $fn$
declare links jsonb;
begin
 if new.kind='players' and tg_op='UPDATE' and nullif(old.data->>'mergedInto','') is not null then
   new.data:=old.data;new.deleted:=true;
 elsif new.kind in('societies','comps','cards','leagues','societyInvites','appFields')
 and not (new.kind='appFields' and new.data->>'field'='identityLink') then
   select jsonb_object_agg(record_id,private.ggc_canonical_player_id(record_id)) into links
   from public.ggc_records where kind='players' and nullif(data->>'mergedInto','') is not null
     and new.data::text like '%'||record_id||'%';
   if links is not null then new.data:=private.ggc_remap_identity_json(new.data,links); end if;
 end if;
 return new;
end;
$fn$;
revoke all on function private.ggc_guard_merged_identity() from public,anon,authenticated;
drop trigger if exists ggc_guard_merged_identity on public.ggc_records;
create trigger ggc_guard_merged_identity before insert or update on public.ggc_records
 for each row execute function private.ggc_guard_merged_identity();

-- Test databases do not contain these live accounts: keep their fixture data.
do $repair$
begin
 if exists(select 1 from auth.users where id='c66cb521-b610-4f3f-9b1a-f558c68123e4' and deleted_at is null) then
   perform private.ggc_merge_registered_identity('wl-colin-boyles','c66cb521-b610-4f3f-9b1a-f558c68123e4','identity-repair:colin:2026-12-02');
 end if;
 if exists(select 1 from auth.users where id='f4626a4c-3810-47b6-953b-dabe3755e28e' and deleted_at is null)
 and exists(select 1 from public.ggc_records where kind='players' and record_id='0d50e393-a9a6-4967-98c2-9b8a1ba26595' and not deleted) then
   perform private.ggc_merge_registered_identity('0d50e393-a9a6-4967-98c2-9b8a1ba26595','f4626a4c-3810-47b6-953b-dabe3755e28e','identity-repair:dan:2026-12-02');
 end if;
end;
$repair$;
