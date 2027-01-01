-- Internal checkpoint; never stores scorecards, people or payment data.
create table if not exists public.ggc_progression_checkpoint (
 singleton boolean primary key default true check(singleton),
 fingerprint text not null,
 next_check timestamptz not null
);
alter table public.ggc_progression_checkpoint enable row level security;
revoke all on public.ggc_progression_checkpoint from public, anon, authenticated;
grant select,insert,update on public.ggc_progression_checkpoint to service_role;

-- The fingerprint and delta are evaluated under one statement snapshot.
create or replace function public.ggc_builder_progression_delta(p_known jsonb default '[]'::jsonb)
returns jsonb language sql stable security invoker set search_path='' as $fn$
 with current_rows as materialized (
  select kind,record_id,version,owner_id,data from public.ggc_records
  where not deleted and kind in ('players','courses','cards','comps','leagues','societies')
 ), current_fingerprint as (
  select md5(coalesce(string_agg(kind||':'||record_id||':'||version::text,'|' order by kind,record_id),'')) as fingerprint from current_rows
 ), known as (
  select kind,record_id,version from jsonb_to_recordset(p_known) as k(kind text,record_id text,version text)
 ), changed as (
  select r.* from current_rows r where not exists(select 1 from known k where k.kind=r.kind and k.record_id=r.record_id and k.version=r.version::text)
 ), removed as (
  select k.* from known k where not exists(select 1 from current_rows r where r.kind=k.kind and r.record_id=k.record_id)
 ), gate as (
  select f.fingerprint, exists(select 1 from public.ggc_progression_checkpoint c where c.singleton and c.fingerprint=f.fingerprint and c.next_check>statement_timestamp()) as unchanged
  from current_fingerprint f
 )
 select case when g.unchanged then jsonb_build_object('skip',true)
 else jsonb_build_object('skip',false,'fingerprint',g.fingerprint,
 'records',coalesce((select jsonb_agg(jsonb_build_object('kind',r.kind,'record_id',r.record_id,'version',r.version::text,'owner_id',r.owner_id,'data',r.data) order by r.kind,r.record_id) from changed r),'[]'::jsonb),
 'removed',coalesce((select jsonb_agg(jsonb_build_object('kind',k.kind,'record_id',k.record_id)) from removed k),'[]'::jsonb),
 'order',case when exists(select 1 from changed) or exists(select 1 from removed) then coalesce((select jsonb_agg(jsonb_build_array(kind,record_id) order by kind,record_id) from current_rows),'[]'::jsonb) else null end)
 end from gate g
$fn$;
revoke all on function public.ggc_builder_progression_delta(jsonb) from public,anon,authenticated;
grant execute on function public.ggc_builder_progression_delta(jsonb) to service_role;

-- Only acknowledge a successful no-op evaluation. A concurrent edit invalidates
-- the old fingerprint automatically; a failed write never advances the checkpoint.
create or replace function public.ggc_ack_builder_progression(p_fingerprint text,p_next_check timestamptz)
returns void language sql security invoker set search_path='' as $fn$
 insert into public.ggc_progression_checkpoint(singleton,fingerprint,next_check)
 values(true,p_fingerprint,least(p_next_check,statement_timestamp()+interval '15 minutes'))
 on conflict(singleton) do update set fingerprint=excluded.fingerprint,next_check=excluded.next_check
$fn$;
revoke all on function public.ggc_ack_builder_progression(text,timestamptz) from public,anon,authenticated;
grant execute on function public.ggc_ack_builder_progression(text,timestamptz) to service_role;
