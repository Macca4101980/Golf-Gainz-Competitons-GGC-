-- General Roll-ups can draw two-player groups; existing three/four-balls are unchanged.
-- Draw announcements are created in the same transaction as the saved draw.
create or replace function private.ggc_swindle_draw_updates()
returns trigger language plpgsql security definer set search_path=''
as $$
declare
 actor text; draw_group_id text; league jsonb; society jsonb; draw jsonb; item jsonb;
 revision text; player_id text; names text; seen text[]:='{}'; allowed text[];
begin
 if new.kind<>'comps' or new.deleted then return new; end if;
 revision:=new.data->>'swindleDrawRevision';
 if revision is null then return new; end if;
 if tg_op='UPDATE' and old.data->>'swindleDrawRevision'=revision then
  if old.data->'swindleDraw' is distinct from new.data->'swindleDraw' then
   -- Tee-time edits are allowed without resending the draw.
   if (select jsonb_agg(jsonb_build_object('id',g->'id','playerIds',g->'playerIds','captainId',g->'captainId')) from jsonb_array_elements(old.data->'swindleDraw') g)
      is distinct from
      (select jsonb_agg(jsonb_build_object('id',g->'id','playerIds',g->'playerIds','captainId',g->'captainId')) from jsonb_array_elements(new.data->'swindleDraw') g)
   then raise exception 'GGC_DRAW_REVISION_REQUIRED'; end if;
  end if;
  return new;
 end if;
 actor:=private.ggc_current_player_id(); draw_group_id:=new.data->>'societyId';
 if actor is null or not private.ggc_updates_group_admin(draw_group_id) then raise exception 'GGC_GROUP_ADMIN_REQUIRED'; end if;
 select data into league from public.ggc_records where kind='leagues' and record_id=new.data->>'leagueId' and not deleted;
 if league->>'builderTemplateId' is distinct from 'swindle-rollup' or league->>'societyId' is distinct from draw_group_id or league ? 'historicalSwindle' then raise exception 'GGC_SWINDLE_REQUIRED'; end if;
 if exists(select 1 from public.ggc_records where kind='cards' and data->>'compId'=new.record_id and not deleted and nullif(data->>'mergedIntoCardId','') is null and exists(select 1 from jsonb_array_elements(coalesce(data->'gross','[]')) score where score<>'null'::jsonb and score<>'""'::jsonb)) then raise exception 'GGC_DRAW_LOCKED_AFTER_SCORING'; end if;
 if revision !~ '^[a-f0-9-]{36}$' then raise exception 'GGC_INVALID_DRAW'; end if;
 draw:=new.data->'swindleDraw';
 if jsonb_typeof(draw) is distinct from 'array' or jsonb_array_length(draw) not between 1 and 25 then raise exception 'GGC_INVALID_DRAW'; end if;
 select data into society from public.ggc_records where kind='societies' and record_id=draw_group_id and not deleted;
 select array_agg(distinct id) into allowed from jsonb_array_elements_text(coalesce(society->'members','[]')||coalesce(league->'memberIds','[]')) id;
 for item in select value from jsonb_array_elements(draw) loop
  if jsonb_typeof(item->'playerIds') is distinct from 'array' or jsonb_array_length(item->'playerIds') not between 2 and 4 then raise exception 'GGC_INVALID_DRAW'; end if;
  if item->>'captainId' is distinct from item->'playerIds'->>0 then raise exception 'GGC_INVALID_DRAW'; end if;
  for player_id in select value from jsonb_array_elements_text(item->'playerIds') loop
   if player_id=any(seen) or not coalesce(player_id=any(allowed),false) then raise exception 'GGC_INVALID_DRAW_PLAYER'; end if;
   seen:=array_append(seen,player_id);
  end loop;
 end loop;
 if cardinality(seen)<>(select count(*) from jsonb_array_elements_text(new.data->'swindlePlayerIds')) or not seen @> array(select jsonb_array_elements_text(new.data->'swindlePlayerIds')) then raise exception 'GGC_DRAW_ATTENDANCE_MISMATCH'; end if;
 update public.ggc_group_updates u set deleted_at=now() where u.group_id=draw_group_id and left(event_key,length('swindle-draw:'||new.record_id||':'))='swindle-draw:'||new.record_id||':' and deleted_at is null;
 for item in select value from jsonb_array_elements(draw) loop
  select string_agg(ids.n::text||'. '||coalesce(p.data->>'name','Golfer'),E'\n' order by ids.n) into names from jsonb_array_elements_text(item->'playerIds') with ordinality ids(id,n) left join public.ggc_records p on p.kind='players' and p.record_id=ids.id and not p.deleted;
  for player_id in select value from jsonb_array_elements_text(item->'playerIds') loop
   perform private.ggc_insert_system_update(draw_group_id,'swindle-draw:'||new.record_id||':'||revision||':'||player_id,
    'Your Roll-up playing group',coalesce(new.data->>'name','Swindle')||E'\n'||names,
    'member',player_id,actor);
  end loop;
 end loop;
 return new;
end $$;
revoke all on function private.ggc_swindle_draw_updates() from public,anon,authenticated;
drop trigger if exists ggc_swindle_draw_updates on public.ggc_records;
create trigger ggc_swindle_draw_updates after insert or update of data on public.ggc_records for each row execute function private.ggc_swindle_draw_updates();
