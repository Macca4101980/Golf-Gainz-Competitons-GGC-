-- Preserve the explicit old-to-registered identity when a placeholder and a
-- claimed golfer coexist. Scorecard writes are canonicalised before the
-- existing same-playing-group permission check; no write boundary is relaxed.

insert into public.ggc_record_migration_snapshots(
  source_state_id,
  source_updated_at,
  payload
)
select
  'identity-repair:wl-heir-shmidt:2026-11-29',
  max(updated_at),
  jsonb_build_object(
    'reason', 'Merge the legacy Heir Shmidt placeholder into the registered golfer',
    'records', jsonb_agg(to_jsonb(records) order by kind, record_id)
  )
from public.ggc_records records
where (kind = 'players' and record_id = 'wl-heir-shmidt')
   or (kind = 'comps' and data->'entries' ? 'wl-heir-shmidt')
on conflict do nothing;

update public.ggc_records
set data = jsonb_set(
      jsonb_set(data, '{mergedInto}', to_jsonb('521e9555-9dc4-43cf-aa07-a1879a4cc935'::text), true),
      '{updatedAt}',
      to_jsonb(now()::text),
      true
    ),
    version = version + 1,
    updated_at = now()
where kind = 'players'
  and record_id = 'wl-heir-shmidt'
  and coalesce(data->>'mergedInto', '') <> '521e9555-9dc4-43cf-aa07-a1879a4cc935';

-- Remove the stale placeholder from competition entry lists while preserving
-- array order and avoiding a duplicate when the registered ID is already there.
update public.ggc_records record
set data = jsonb_set(record.data, '{entries}', (
      select coalesce(jsonb_agg(to_jsonb(mapped.player_id) order by mapped.first_position), '[]'::jsonb)
      from (
        select player_id, min(position) as first_position
        from (
          select
            case
              when value = 'wl-heir-shmidt' then '521e9555-9dc4-43cf-aa07-a1879a4cc935'
              else value
            end as player_id,
            position
          from jsonb_array_elements_text(record.data->'entries') with ordinality as entry(value, position)
        ) normalised
        group by player_id
      ) mapped
    ), true),
    version = record.version + 1,
    updated_at = now()
where record.kind = 'comps'
  and record.data->'entries' ? 'wl-heir-shmidt';

-- Keep the legacy snapshot path consistent for any client that has not yet
-- moved to field-level records.
insert into public.ggc_identity_merge_backups (
  backup_id,
  original_payload,
  original_updated_at
)
select
  'heir-shmidt-identity-repair-2026-11-29',
  state.payload,
  state.updated_at
from public.ggc_state state
where state.id = 'main'
on conflict (backup_id) do nothing;

update public.ggc_state state
set payload = jsonb_set(
      jsonb_set(
        jsonb_set(
          state.payload,
          '{identityLinks,wl-heir-shmidt}',
          to_jsonb('521e9555-9dc4-43cf-aa07-a1879a4cc935'::text),
          true
        ),
        '{players}',
        coalesce((
          select jsonb_agg(
            case
              when player->>'id' = 'wl-heir-shmidt'
                then jsonb_set(player, '{mergedInto}', to_jsonb('521e9555-9dc4-43cf-aa07-a1879a4cc935'::text), true)
              else player
            end
            order by position
          )
          from jsonb_array_elements(state.payload->'players') with ordinality as players(player, position)
        ), '[]'::jsonb),
        true
      ),
      '{comps}',
      coalesce((
        select jsonb_agg(
          case
            when jsonb_typeof(comp->'entries') = 'array' and comp->'entries' ? 'wl-heir-shmidt'
              then jsonb_set(comp, '{entries}', (
                select jsonb_agg(to_jsonb(mapped.player_id) order by mapped.first_position)
                from (
                  select player_id, min(entry_position) as first_position
                  from (
                    select
                      case
                        when value = 'wl-heir-shmidt' then '521e9555-9dc4-43cf-aa07-a1879a4cc935'
                        else value
                      end as player_id,
                      entry_position
                    from jsonb_array_elements_text(comp->'entries') with ordinality as entries(value, entry_position)
                  ) normalised_entries
                  group by player_id
                ) mapped
              ), true)
            else comp
          end
          order by comp_position
        )
        from jsonb_array_elements(state.payload->'comps') with ordinality as comps(comp, comp_position)
      ), '[]'::jsonb),
      true
    ),
    updated_at = now()
where state.id = 'main';

create or replace function private.ggc_canonical_player_id(p_player_id text)
returns text
language sql
stable
security definer
set search_path = ''
as $$
 with recursive aliases(player_id, depth, visited) as (
  select p_player_id, 0, array[p_player_id]::text[]
  union all
  select nullif(player.data->>'mergedInto', ''), aliases.depth + 1,
         aliases.visited || nullif(player.data->>'mergedInto', '')
  from aliases
  join public.ggc_records player
    on player.kind = 'players'
   and player.record_id = aliases.player_id
  where aliases.depth < 16
    and nullif(player.data->>'mergedInto', '') is not null
    and not (nullif(player.data->>'mergedInto', '') = any(aliases.visited))
 )
 select player_id
 from aliases
 where player_id is not null
 order by depth desc
 limit 1;
$$;

revoke all on function private.ggc_canonical_player_id(text) from public, anon;
grant execute on function private.ggc_canonical_player_id(text) to authenticated;

create or replace function public.ggc_save_record(
 p_kind text,
 p_id text,
 p_data jsonb,
 p_expected_version bigint,
 p_deleted boolean default false
)
returns bigint
language plpgsql
set search_path to 'public'
as $function$
declare
 v_version bigint;
 v_old_data jsonb;
 v_owner uuid;
 v_player_id text;
begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 if p_kind not in ('players','societies','comps','cards','leagues','courses','audit','societyInvites','appFields') then raise exception 'Invalid record type'; end if;
 if p_id is null or length(p_id) not between 1 and 256 or p_data->>'id' is distinct from p_id then raise exception 'Invalid record ID'; end if;

 if p_kind = 'cards' and nullif(p_data->>'playerId', '') is not null then
  v_player_id := private.ggc_canonical_player_id(p_data->>'playerId');
  if v_player_id is not null and v_player_id is distinct from p_data->>'playerId' then
   p_data := jsonb_set(p_data, '{playerId}', to_jsonb(v_player_id), true);
  end if;
 end if;

 if p_expected_version is null then
  if not private.ggc_can_write_record(p_kind,p_data,auth.uid()) then raise exception 'GGC_ACCESS_DENIED'; end if;
  insert into public.ggc_records(kind,record_id,data,deleted,updated_by,owner_id)
  values(p_kind,p_id,p_data,p_deleted,auth.uid(),auth.uid())
  on conflict do nothing returning version into v_version;
 else
  select data,owner_id into v_old_data,v_owner from public.ggc_records where kind=p_kind and record_id=p_id;
  if not found then raise exception 'GGC_VERSION_CONFLICT'; end if;
  if not private.ggc_can_update_record(p_kind,p_id,p_data,v_owner) then raise exception 'GGC_ACCESS_DENIED'; end if;
  update public.ggc_records set data=p_data,deleted=p_deleted,version=version+1,updated_by=auth.uid(),updated_at=now()
   where kind=p_kind and record_id=p_id and version=p_expected_version returning version into v_version;
 end if;
 if v_version is null then raise exception 'GGC_VERSION_CONFLICT'; end if;
 return v_version;
end
$function$;

revoke execute on function public.ggc_save_record(text,text,jsonb,bigint,boolean) from public, anon;
grant execute on function public.ggc_save_record(text,text,jsonb,bigint,boolean) to authenticated;
