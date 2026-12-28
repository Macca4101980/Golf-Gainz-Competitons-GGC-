create or replace function public.ggc_save_round_group(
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
 -- Take the compatibility-projection lock before the RLS-protected SELECT.
 -- If SELECT FOR UPDATE itself waits on a concurrent projection write,
 -- PostgreSQL can recheck a newer row using the earlier statement snapshot.
 -- Acquiring this transaction lock first gives the next SQL statement a
 -- fresh snapshot, without making unrelated teams share a version check.
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('ggc-round-group:'||p_comp_id,0));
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
