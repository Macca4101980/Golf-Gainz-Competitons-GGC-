-- Service-only atomic progression. No rollout rewrite or golfer/card mutation.
create or replace function public.ggc_builder_progression_snapshot()
returns jsonb language sql stable security definer set search_path='' as $fn$
 select jsonb_build_object('records',coalesce(jsonb_agg(jsonb_build_object('kind',kind,'record_id',record_id,'data',data,'owner_id',owner_id) order by kind,record_id),'[]'::jsonb),
 'fingerprint',md5(coalesce(string_agg(kind||':'||record_id||':'||version::text,'|' order by kind,record_id),'')))
 from public.ggc_records where not deleted and kind in('players','courses','cards','comps','leagues','societies')
$fn$;
revoke all on function public.ggc_builder_progression_snapshot() from public,anon,authenticated;
grant execute on function public.ggc_builder_progression_snapshot() to service_role;
create or replace function public.ggc_apply_builder_progression(p_fingerprint text,p_changes jsonb)
returns integer language plpgsql security definer set search_path='' as $fn$
declare current_fingerprint text;item jsonb;existing public.ggc_records%rowtype;count integer:=0;parent jsonb;begin
 perform pg_advisory_xact_lock(hashtextextended('ggc-builder-progression',0));
 -- Row locks stop score edits between validating the snapshot and committing.
 lock table public.ggc_records in share row exclusive mode;
 perform 1 from public.ggc_records where not deleted and kind in('players','courses','cards','comps','leagues','societies') order by kind,record_id for update;
 select md5(coalesce(string_agg(kind||':'||record_id||':'||version::text,'|' order by kind,record_id),'')) into current_fingerprint from public.ggc_records where not deleted and kind in('players','courses','cards','comps','leagues','societies');
 if current_fingerprint is distinct from p_fingerprint then raise exception 'GGC_VERSION_CONFLICT';end if;
 if jsonb_typeof(p_changes)<>'array' or jsonb_array_length(p_changes)>5000 then raise exception 'GGC_INVALID_PROGRESSION_BATCH';end if;
 for item in select value from jsonb_array_elements(p_changes) loop
  if item->>'kind' not in('leagues','comps') or item->'data'->>'id' is distinct from item->>'id' then raise exception 'GGC_INVALID_PROGRESSION_RECORD';end if;
  select * into existing from public.ggc_records where kind=item->>'kind' and record_id=item->>'id';
  if found and(existing.deleted or existing.owner_id is distinct from (item->>'owner_id')::uuid or existing.data->>'societyId' is distinct from item->'data'->>'societyId')then raise exception 'GGC_PROGRESSION_OWNER_CONFLICT';end if;
  if item->>'kind'='leagues' then
   parent:=case when existing.record_id is not null then existing.data else item->'data' end;
   if not(parent ? 'seasonRules' and parent->'seasonRules'<>'null'::jsonb) and coalesce(parent->>'recordType','') not in('matchplay-series','team-event','interclub-series') then raise exception 'GGC_PROGRESSION_NOT_BUILDER';end if;
   if existing.record_id is not null and (((existing.data->'memberIds') is distinct from (item->'data'->'memberIds') and not (existing.data->>'recordType'='team-event' and existing.data ? 'interClubSeriesId' and not exists(select 1 from public.ggc_records card join public.ggc_records comp on comp.kind='comps' and comp.record_id=card.data->>'compId' where card.kind='cards' and not card.deleted and comp.data->>'teamEventId'=existing.record_id and exists(select 1 from jsonb_array_elements(coalesce(card.data->'gross','[]'::jsonb)) score where score<>'null'::jsonb and score<>'""'::jsonb)))) or (existing.data->'handicapSettings') is distinct from (item->'data'->'handicapSettings') or (existing.data->'startingHandicaps') is distinct from (item->'data'->'startingHandicaps'))then raise exception 'GGC_PROGRESSION_ROSTER_OR_HANDICAP_CHANGE';end if;
  else
   select data into parent from public.ggc_records where kind='leagues' and not deleted and record_id in(item->'data'->>'leagueId',item->'data'->>'teamEventId',item->'data'->>'matchplaySeriesId',item->'data'->>'interClubSeriesId') limit 1;
   if parent is null or (not(parent ? 'seasonRules' and parent->'seasonRules'<>'null'::jsonb) and coalesce(parent->>'recordType','') not in('matchplay-series','team-event','interclub-series')) then raise exception 'GGC_PROGRESSION_NOT_BUILDER';end if;
  end if;
  insert into public.ggc_records(kind,record_id,data,owner_id,version,deleted,updated_at)
   values(item->>'kind',item->>'id',item->'data',(item->>'owner_id')::uuid,1,false,now())
   on conflict(kind,record_id) do update set data=excluded.data,version=public.ggc_records.version+1,updated_at=now();
  count:=count+1;
 end loop;return count;
end;$fn$;
revoke all on function public.ggc_apply_builder_progression(text,jsonb) from public,anon,authenticated;
grant execute on function public.ggc_apply_builder_progression(text,jsonb) to service_role;
-- The endpoint is deployment-specific; the same file can be applied to test and live.
-- cron is installed only after the worker has been deployed and verified.
-- Reuse this environment's existing scheduler destination and secret. Test can
-- never accidentally call production when this migration is applied there.
do $job$
declare project_url text;command_text text;begin
 select substring(command from 'https://[a-z0-9]+[.]supabase[.]co') into project_url
 from cron.job where active and command like '%/functions/v1/ggc-push%' order by jobid desc limit 1;
 if project_url is null then raise exception 'GGC_ENVIRONMENT_SCHEDULER_URL_REQUIRED';end if;
 command_text:=format($sql$select net.http_post(url:=%L,headers:=jsonb_build_object('Content-Type','application/json','x-ggc-scheduler-secret',(select decrypted_secret from vault.decrypted_secrets where name='ggc_scheduler_secret' order by created_at desc limit 1)),body:='{}'::jsonb,timeout_milliseconds:=30000);$sql$,project_url||'/functions/v1/ggc-competition-progress');
 perform cron.schedule('ggc-builder-progress-every-minute','* * * * *',command_text);
end;$job$;
