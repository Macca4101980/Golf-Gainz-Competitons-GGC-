-- Phase 1: isolated group records with a transactionally maintained legacy
-- projection for old clients, public results, notifications and card RLS.
-- No competition/card data is rewritten during the backfill.
create table private.ggc_round_group_records (
 competition_id text not null,
 group_id text not null,
 data jsonb not null,
 version bigint not null default 1 check(version>0),
 deleted boolean not null default false,
 primary key(competition_id,group_id),
 check(data->>'id' is not null and data->>'id'=group_id)
);
alter table private.ggc_round_group_records enable row level security;
revoke all on private.ggc_round_group_records from public,anon,authenticated;

-- Fail rather than silently drop or collapse existing historical scorecards.
insert into private.ggc_round_group_records(competition_id,group_id,data)
select c.record_id,g->>'id',g from public.ggc_records c
cross join lateral jsonb_array_elements(case when jsonb_typeof(c.data->'roundGroups')='array' then c.data->'roundGroups' else '[]'::jsonb end) g
where c.kind='comps' and not c.deleted;

-- Legacy management/identity/old-client writes still maintain the normalized
-- group rows in the same transaction; unchanged groups are never updated.
create function private.ggc_sync_round_group_records() returns trigger
language plpgsql security definer set search_path='' as $$
declare groups jsonb;
begin
 if tg_op='DELETE' then
  if old.kind='comps' then update private.ggc_round_group_records set deleted=true,version=version+1 where competition_id=old.record_id and not deleted; end if;
  return old;
 end if;
 if new.kind<>'comps' then return new; end if;
 groups:=case when not new.deleted and jsonb_typeof(new.data->'roundGroups')='array' then new.data->'roundGroups' else '[]'::jsonb end;
 insert into private.ggc_round_group_records as r(competition_id,group_id,data)
 select new.record_id,g->>'id',g from jsonb_array_elements(groups) g
 on conflict(competition_id,group_id) do update set data=excluded.data,deleted=false,version=r.version+1
 where r.data is distinct from excluded.data or r.deleted;
 update private.ggc_round_group_records r set deleted=true,version=r.version+1
 where r.competition_id=new.record_id and not r.deleted and not exists(select 1 from jsonb_array_elements(groups) g where g->>'id'=r.group_id);
 return new;
end $$;
revoke all on function private.ggc_sync_round_group_records() from public,anon,authenticated;
create trigger ggc_sync_round_group_records after insert or update of data,deleted or delete on public.ggc_records
for each row execute function private.ggc_sync_round_group_records();

create or replace function private.ggc_can_update_record(
 p_kind text,p_id text,p_next jsonb,p_owner uuid
) returns boolean
 language plpgsql stable security definer
 set search_path = ''
as $function$
declare
 uid text:=auth.uid()::text;
 current_data jsonb;
 sid text;
 society jsonb;
 myplayerids text[];
 old_entries jsonb;
 new_entries jsonb;
 old_invites jsonb;
 new_invites jsonb;
 old_groups jsonb;
 new_groups jsonb;
 grp jsonb;
 player_ids jsonb;
begin
 if uid is null or exists(select 1 from private.ggc_retired_accounts where source_uid=auth.uid()) then return false; end if;
 select data into current_data
 from public.ggc_records
 where kind=p_kind and record_id=p_id and not deleted;
 if current_data is null then return false; end if;

 -- Existing Admin/Owner rules continue to authorise the full record.
 if private.ggc_record_access(p_kind,current_data,p_owner,true)
    and private.ggc_record_access(p_kind,p_next,p_owner,true) then
  return true;
 end if;
 if p_kind<>'comps' then return false; end if;
 if p_next->>'id' is distinct from p_id
    or p_next->>'societyId' is distinct from current_data->>'societyId' then
  return false;
 end if;

 sid:=current_data->>'societyId';
 select data into society from public.ggc_records
 where kind='societies' and record_id=sid and not deleted;
 if society is null then return false; end if;
 select coalesce(array_agg(record_id),array[]::text[]) into myplayerids
 from public.ggc_records
 where kind='players' and not deleted
   and (data->>'authUserId'=uid or record_id=uid);
 if not (coalesce(society->'members' ?| myplayerids,false)
         or coalesce(society->'members' ? uid,false)) then
  return false;
 end if;

 -- Members cannot change competition settings or pair definitions.
 if (current_data-array['entries','invites','roundGroups']::text[])
    is distinct from
    (p_next-array['entries','invites','roundGroups']::text[]) then
  return false;
 end if;

 old_entries:=case when jsonb_typeof(current_data->'entries')='array' then current_data->'entries' else '[]'::jsonb end;
 new_entries:=case when jsonb_typeof(p_next->'entries')='array' then p_next->'entries' else '[]'::jsonb end;
 -- Existing entrants cannot be removed. A scorer may register a golfer in their own playing group only.
 if exists(select 1 from jsonb_array_elements_text(old_entries) e where not new_entries ? e) then return false; end if;
 if exists(select 1 from jsonb_array_elements_text(new_entries) e
  where not old_entries ? e and not e=any(myplayerids)
    and not (
      (coalesce(society->'members' ? e,false) or coalesce(society->'admins' ? e,false) or society->>'ownerId'=e)
      and exists(select 1 from jsonb_array_elements(case when jsonb_typeof(p_next->'roundGroups')='array' then p_next->'roundGroups' else '[]'::jsonb end) g
       where g->'playerIds' ? e and g->'playerIds' ?| myplayerids)
    )) then return false; end if;

 old_invites:=case when jsonb_typeof(current_data->'invites')='array' then current_data->'invites' else '[]'::jsonb end;
 new_invites:=case when jsonb_typeof(p_next->'invites')='array' then p_next->'invites' else '[]'::jsonb end;
 -- Joining may consume the caller's invitation but cannot edit anyone else's.
 if exists(select 1 from jsonb_array_elements_text(new_invites) e where not old_invites ? e) then return false; end if;
 if exists(select 1 from jsonb_array_elements_text(old_invites) e where not new_invites ? e and not e=any(myplayerids)) then return false; end if;

 old_groups:=case when jsonb_typeof(current_data->'roundGroups')='array' then current_data->'roundGroups' else '[]'::jsonb end;
 new_groups:=case when jsonb_typeof(p_next->'roundGroups')='array' then p_next->'roundGroups' else '[]'::jsonb end;

 -- A member must preserve every playing group that does not contain them.
 if exists(
  select 1 from jsonb_array_elements(old_groups) old_group
  where not coalesce(old_group->'playerIds' ?| myplayerids,false)
    and not exists(select 1 from jsonb_array_elements(new_groups) new_group where new_group=old_group)
 ) then return false; end if;

 -- Every new/changed group must contain the caller, contain 1-4 unique golfers,
 -- and reference golfers who belong to this Group.
 for grp in select value from jsonb_array_elements(new_groups)
 loop
  if exists(select 1 from jsonb_array_elements(old_groups) old_group where old_group=grp) then continue; end if;
  player_ids:=case when jsonb_typeof(grp->'playerIds')='array' then grp->'playerIds' else '[]'::jsonb end;
  if jsonb_array_length(player_ids) not between 1 and 4
     or not coalesce(player_ids ?| myplayerids,false)
     or (select count(*) from jsonb_array_elements_text(player_ids))
        <> (select count(distinct value) from jsonb_array_elements_text(player_ids)) then
   return false;
  end if;
  if exists(
   select 1 from jsonb_array_elements_text(player_ids) pid
   where not (coalesce(society->'members' ? pid,false)
              or coalesce(society->'admins' ? pid,false)
              or society->>'ownerId'=pid)
  ) then return false; end if;
 end loop;

 -- No golfer can be placed in two live groups in the same competition.
 if exists(
  select pid from jsonb_array_elements(new_groups) g
  cross join lateral jsonb_array_elements_text(case when jsonb_typeof(g->'playerIds')='array' then g->'playerIds' else '[]'::jsonb end) pid
  group by pid having count(*)>1
 ) then return false; end if;
 return true;
end $function$;

revoke all on function private.ggc_can_update_record(text,text,jsonb,uuid) from public,anon;
grant execute on function private.ggc_can_update_record(text,text,jsonb,uuid) to authenticated,service_role;


-- A golfer sends a single group and its own prior value. No shared competition
-- version is required for this operation: other groups may have saved since
-- the device loaded. The parent lock is only for the legacy projection and
-- roster uniqueness; group revisions and unrelated fields remain independent.
create function public.ggc_save_round_group(
 p_comp_id text,p_group_id text,p_expected_group jsonb,p_next_group jsonb,
 p_entries_added text[],p_invites_removed text[],p_updated_at text default null
) returns boolean language plpgsql security invoker set search_path='' as $$
declare
 c public.ggc_records%rowtype;
 groups jsonb;
 current_group jsonb;
 next_data jsonb;
 eid text;
 actor_ids text[];
begin
 if auth.uid() is null then raise exception 'GGC_ACCESS_DENIED'; end if;
 if p_comp_id is null or p_entries_added is null or p_invites_removed is null then raise exception 'GGC_INVALID_RECORD_DATA'; end if;
 if p_group_id is null then
  if p_expected_group is not null or p_next_group is not null then raise exception 'GGC_INVALID_RECORD_DATA'; end if;
 else
  if jsonb_typeof(p_next_group) is distinct from 'object' or p_next_group->>'id' is distinct from p_group_id
   or (p_expected_group is not null and p_expected_group->>'id' is distinct from p_group_id) then raise exception 'GGC_INVALID_RECORD_DATA'; end if;
 end if;
 select * into c from public.ggc_records where kind='comps' and record_id=p_comp_id and not deleted for update;
 if not found then raise exception 'GGC_ACCESS_DENIED'; end if;
 if not private.ggc_record_access('comps',c.data,c.owner_id,false) then raise exception 'GGC_ACCESS_DENIED'; end if;
 next_data:=c.data;
 groups:=case when jsonb_typeof(c.data->'roundGroups')='array' then c.data->'roundGroups' else '[]'::jsonb end;
 if p_group_id is not null then
  select g into current_group from jsonb_array_elements(groups) g where g->>'id'=p_group_id;
  if not private.ggc_record_access('comps',c.data,c.owner_id,true) then
   select coalesce(array_agg(record_id),array[]::text[]) into actor_ids
    from public.ggc_records where kind='players' and not deleted and (data->>'authUserId'=auth.uid()::text or record_id=auth.uid()::text);
   if not coalesce(p_next_group->'playerIds' ?| actor_ids,false)
    or (current_group is not null and not coalesce(current_group->'playerIds' ?| actor_ids,false)) then raise exception 'GGC_ACCESS_DENIED'; end if;
  end if;
  -- Exact group-level compare-and-swap. Retry of an already applied request is
  -- harmless, but a disputed change to the same team is never silently lost.
  if current_group is distinct from p_expected_group and current_group is distinct from p_next_group then raise exception 'GGC_VERSION_CONFLICT'; end if;
  if current_group is null then groups:=groups||jsonb_build_array(p_next_group);
  else
   select jsonb_agg(case when g->>'id'=p_group_id then p_next_group else g end order by ord) into groups from jsonb_array_elements(groups) with ordinality as t(g,ord);
  end if;
  next_data:=jsonb_set(next_data,'{roundGroups}',groups,true);
 end if;
 foreach eid in array p_entries_added loop
  if not coalesce(next_data->'entries' ? eid,false) then next_data:=jsonb_set(next_data,'{entries}',coalesce(next_data->'entries','[]'::jsonb)||jsonb_build_array(eid),true); end if;
 end loop;
 foreach eid in array p_invites_removed loop
  if coalesce(next_data->'invites' ? eid,false) then next_data:=jsonb_set(next_data,'{invites}',(next_data->'invites')-eid,true); end if;
 end loop;
 if p_updated_at is not null then
  if not private.ggc_record_access('comps',c.data,c.owner_id,true) then raise exception 'GGC_ACCESS_DENIED'; end if;
  -- A stale timestamp must not replace the competition's later timestamp.
  if nullif(c.data->>'updatedAt','') is null or p_updated_at::timestamptz>(c.data->>'updatedAt')::timestamptz then next_data:=jsonb_set(next_data,'{updatedAt}',to_jsonb(p_updated_at),true); end if;
 end if;
 if not private.ggc_can_update_record('comps',p_comp_id,next_data,c.owner_id) then raise exception 'GGC_ACCESS_DENIED'; end if;
 if next_data is distinct from c.data then
  update public.ggc_records set data=next_data,version=version+1,updated_by=auth.uid(),updated_at=now()
   where kind='comps' and record_id=p_comp_id and version=c.version;
  if not found then raise exception 'GGC_VERSION_CONFLICT'; end if;
 end if;
 return true;
end $$;
revoke execute on function public.ggc_save_round_group(text,text,jsonb,jsonb,text[],text[],text) from public,anon;
grant execute on function public.ggc_save_round_group(text,text,jsonb,jsonb,text[],text[],text) to authenticated;
