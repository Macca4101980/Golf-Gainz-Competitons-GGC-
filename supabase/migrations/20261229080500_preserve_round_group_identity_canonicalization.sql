-- Preserve the live merged-identity compatibility check while retaining scoped teammate entry and retired-account protections.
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
 -- Resolve retired golfer IDs in proposed round groups before the existing
 -- membership check. Preserve order and duplicates so existing guards
 -- still reject duplicate or overlapping groups after canonicalization.
 if jsonb_typeof(p_next->'roundGroups')='array' then
  p_next:=jsonb_set(p_next,'{roundGroups}',coalesce((
   select jsonb_agg(case when jsonb_typeof(g->'playerIds')='array' then
    jsonb_set(g,'{playerIds}',coalesce((
     select jsonb_agg(case when jsonb_typeof(pid)='string' then
      to_jsonb(coalesce(private.ggc_canonical_player_id(pid#>>'{}'),pid#>>'{}')) else pid end order by ord)
     from jsonb_array_elements(g->'playerIds') with ordinality p(pid,ord)
    ),'[]'::jsonb)) else g end order by grp_ord)
   from jsonb_array_elements(p_next->'roundGroups') with ordinality a(g,grp_ord)
  ),'[]'::jsonb));
 end if;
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

