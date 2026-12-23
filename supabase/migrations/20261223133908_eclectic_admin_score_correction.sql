-- Authorised administrator amendments to a submitted paid Eclectic day.
-- A single hole can change; entries, history structure, fees and handicap snapshots cannot.
create table if not exists private.ggc_eclectic_score_corrections (
 id bigint generated always as identity primary key,
 card_id text not null, competition_id text not null, schedule_id text not null,
 hole integer not null check(hole between 1 and 18),
 old_gross jsonb not null, new_gross integer not null check(new_gross between 0 and 99),
 actor_id uuid, database_actor text not null,
 corrected_at timestamptz not null default now()
);
alter table private.ggc_eclectic_score_corrections enable row level security;
revoke all on private.ggc_eclectic_score_corrections from public,anon,authenticated;

create or replace function private.ggc_audit_eclectic_amendment(old_data jsonb,new_data jsonb,c jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare before_round jsonb; after_round jsonb; before_gross jsonb; after_gross jsonb;
 prior jsonb:=old_data->'eclecticRounds'; proposed jsonb:=new_data->'eclecticRounds';
 changed int:=0; changed_hole int; changed_day text; previous_score jsonb; next_score int;
 r int; h int;
begin
 if not (private.ggc_updates_group_admin(c->>'societyId') or
   (auth.uid() is null and session_user='postgres' and current_setting('role',true) in ('none','postgres')))
   then raise exception 'GGC_ACCESS_DENIED'; end if;
 if c->>'status' not in ('live','scheduled') or (c->>'ends')::timestamptz<=clock_timestamp()
   then raise exception 'GGC_ENTRY_CORRECTION_CLOSED'; end if;
 if (old_data-'eclecticRounds') is distinct from (new_data-'eclecticRounds')
    or jsonb_typeof(prior) is distinct from 'array' or jsonb_typeof(proposed) is distinct from 'array'
    or jsonb_array_length(prior)<>jsonb_array_length(proposed)
 then raise exception 'GGC_ENTRY_CORRECTION_INVALID'; end if;
 for r in 0..jsonb_array_length(prior)-1 loop
   before_round:=prior->r; after_round:=proposed->r;
   if before_round=after_round then continue; end if;
   before_gross:=before_round->'gross'; after_gross:=after_round->'gross';
   if (before_round-'gross') is distinct from (after_round-'gross')
     or jsonb_typeof(before_gross) is distinct from 'array' or jsonb_typeof(after_gross) is distinct from 'array'
     or jsonb_array_length(before_gross)<>18 or jsonb_array_length(after_gross)<>18
     or not (old_data->'eclecticStarts' ? (before_round->>'scheduleId'))
     or not exists(select 1 from jsonb_array_elements(c->'roundSchedule') d where d->>'id'=before_round->>'scheduleId')
     then raise exception 'GGC_ENTRY_CORRECTION_INVALID'; end if;
   for h in 0..17 loop
     if before_gross->h is distinct from after_gross->h then
       changed:=changed+1; changed_hole:=h+1; changed_day:=before_round->>'scheduleId'; previous_score:=before_gross->h;
       if jsonb_typeof(after_gross->h) is distinct from 'number' or coalesce(after_gross->>h,'') !~ '^[0-9]{1,2}$'
          then raise exception 'GGC_ENTRY_CORRECTION_INVALID'; end if;
       next_score:=(after_gross->>h)::int;
     end if;
   end loop;
 end loop;
 if changed<>1 or changed_day is null then raise exception 'GGC_ENTRY_CORRECTION_INVALID'; end if;
 insert into private.ggc_eclectic_score_corrections(card_id,competition_id,schedule_id,hole,old_gross,new_gross,actor_id,database_actor)
 values(old_data->>'id',old_data->>'compId',changed_day,changed_hole,previous_score,next_score,auth.uid(),session_user);
end $$;
revoke all on function private.ggc_audit_eclectic_amendment(jsonb,jsonb,jsonb) from public,anon,authenticated;
-- Allow future appended Eclectic days; preserve all paid starts, history and original round IDs.
create or replace function private.ggc_eclectic_entry_guard() returns trigger
language plpgsql security definer set search_path='' as $$
declare
 c jsonb; w jsonb; prior jsonb; starts jsonb; history jsonb; entry jsonb;
 at_time timestamptz; n integer; old_n integer; i integer; day_id text; previous_date date;
begin
 if old.kind='cards' and old.data ? 'eclecticStarts' and
    (tg_op='DELETE' or new.deleted or new.kind<>old.kind or new.record_id<>old.record_id
     or new.data->'compId' is distinct from old.data->'compId'
     or new.data->'playerId' is distinct from old.data->'playerId'
     or not (new.data ? 'eclecticStarts')) then raise exception 'GGC_ENTRY_PROTECTED'; end if;
 if old.kind='comps' and old.data ? 'dailyEntryPence' and
    (tg_op='DELETE' or new.deleted or new.kind<>old.kind or new.record_id<>old.record_id
     or not (new.data ? 'dailyEntryPence')) and exists(
     select 1 from public.ggc_records where kind='cards' and not deleted and data->>'compId'=old.record_id)
    then raise exception 'GGC_ENTRY_PROTECTED'; end if;
 if tg_op='DELETE' then return old; end if;
 if new.kind='comps' and new.data ? 'dailyEntryPence' and not new.deleted then
   c:=new.data;
   n:=jsonb_array_length(c->'roundSchedule');
   if (c->>'format'='eclectic' and private.ggc_valid_eclectic_money(c) and c->>'holesMode'='18'
       and c->>'leagueId' is null and n between 2 and 20 and c->'eclecticRounds'=to_jsonb(n)
       and jsonb_array_length(c#>'{courseSnapshot,tee,holes}')=18
       and (select count(distinct d->>'id') from jsonb_array_elements(c->'roundSchedule') d)=n)
       is not true then raise exception 'GGC_ENTRY_SETUP'; end if;
   if exists(select 1 from public.ggc_records where kind='cards' and not deleted and data->>'compId'=new.record_id)
      and exists(select 1 from unnest(array['dailyEntryPence','course','tee','courseSnapshot','eclecticScoring','handicapAllowance']) k
                 where c->k is distinct from old.data->k)
      or (exists(select 1 from public.ggc_records where kind='cards' and not deleted and data->>'compId'=new.record_id)
       and coalesce(c->'eclecticMoney','{"allowMultiple":true,"ties":"share","pots":{"front9":{"pence":100,"places":[100,0,0]},"back9":{"pence":100,"places":[100,0,0]},"overall":{"pence":100,"places":[100,0,0]}}}'::jsonb) is distinct from coalesce(old.data->'eclecticMoney','{"allowMultiple":true,"ties":"share","pots":{"front9":{"pence":100,"places":[100,0,0]},"back9":{"pence":100,"places":[100,0,0]},"overall":{"pence":100,"places":[100,0,0]}}}'::jsonb))
      then raise exception 'GGC_ENTRY_LOCKED'; end if;
   -- Existing paid round identifiers are append-only; a live event may add
   -- future days before its original close, without changing card history.
   if old.data ? 'dailyEntryPence' then
     old_n:=jsonb_array_length(old.data->'roundSchedule');
     if n<old_n then raise exception 'GGC_ENTRY_DAY_LOCKED'; end if;
     if n>old_n and (coalesce(old.data->>'status','') not in ('scheduled','live','draft')
       or (old.data->>'ends')::timestamptz<=clock_timestamp())
       then raise exception 'GGC_ENTRY_DAY_LOCKED'; end if;
   end if;
   for i in 0..n-1 loop
     w:=c->'roundSchedule'->i;
     prior:=old.data->'roundSchedule'->i;
     at_time:=(w->>'starts')::timestamptz;
     if (w->>'id'<>'' and at_time<(w->>'ends')::timestamptz and
         (at_time at time zone 'Europe/London')::date=((w->>'ends')::timestamptz at time zone 'Europe/London')::date
         and (i=0 or (at_time at time zone 'Europe/London')::date>previous_date)
         and (i<>0 or at_time=(c->>'starts')::timestamptz)
         and (i<>n-1 or (w->>'ends')::timestamptz=(c->>'ends')::timestamptz)) is not true
       then raise exception 'GGC_ENTRY_SCHEDULE'; end if;
     previous_date:=(at_time at time zone 'Europe/London')::date;
     if old_n is not null and i>=old_n and at_time<=clock_timestamp()
       then raise exception 'GGC_ENTRY_DAY_LOCKED'; end if;
     if old.data ? 'dailyEntryPence' and prior is not null and
       (prior->'id' is distinct from w->'id' or
        ((prior->>'starts')::timestamptz<=clock_timestamp() and
        (prior->'starts' is distinct from w->'starts' or prior->'ends' is distinct from w->'ends')))
       then raise exception 'GGC_ENTRY_DAY_LOCKED'; end if;
   end loop;
 elsif new.kind='cards' and not new.deleted then
   select data into c from public.ggc_records where kind='comps' and record_id=new.data->>'compId'
    and not deleted and data ? 'dailyEntryPence' for share;
   if c is null then
     if new.data ? 'eclecticStarts' then raise exception 'GGC_ENTRY_EVENT_REQUIRED'; end if;
     return new;
   end if;
   -- Existing history is immutable except an audited, exact single-hole administrator correction.
   if tg_op='UPDATE' and old.data ? 'eclecticRounds' and new.data ? 'eclecticRounds'
      and jsonb_array_length(old.data->'eclecticRounds')=jsonb_array_length(new.data->'eclecticRounds')
      and old.data->'eclecticRounds' is distinct from new.data->'eclecticRounds' then
     if new.version<>old.version+1 or new.owner_id is distinct from old.owner_id then
       raise exception 'GGC_ENTRY_CORRECTION_INVALID'; end if;
     perform private.ggc_audit_eclectic_amendment(old.data,new.data,c);
     return new;
   end if;
   at_time:=clock_timestamp();
   select value,ordinality::int into w,i from jsonb_array_elements(c->'roundSchedule') with ordinality
     where at_time >= (value->>'starts')::timestamptz and at_time < (value->>'ends')::timestamptz;
   day_id:=w->>'id';
   if (day_id=new.data->>'eclecticDayId' and c->>'status' in ('scheduled','live')
       and new.data->>'playerId'<>'' and new.data->'courseId'=c->'course' and new.data->'tee'=c->'tee'
       and new.data->'societyId'=c->'societyId' and (tg_op='INSERT' or (old.kind='cards' and old.data ? 'eclecticStarts' and not old.deleted)))
      is not true then raise exception 'GGC_ENTRY_CLOSED'; end if;
   starts:=coalesce(old.data->'eclecticStarts','[]');
   if not (starts ? day_id) then starts:=starts||jsonb_build_array(day_id); end if;
   if starts is distinct from new.data->'eclecticStarts' then raise exception 'GGC_ENTRY_DUPLICATE_OR_MISSING'; end if;
   prior:=coalesce(old.data->'eclecticRounds','[]');
   history:=coalesce(new.data->'eclecticRounds','[]');
   n:=jsonb_array_length(prior);
   if exists(select 1 from jsonb_array_elements(prior) r where r->>'scheduleId'=day_id)
      then raise exception 'GGC_ENTRY_ALREADY_SUBMITTED'; end if;
   if history<>prior then
     entry:=history->n;
     if (jsonb_array_length(history)=n+1 and history-n=prior and entry->>'scheduleId'=day_id
       and entry->'round'=to_jsonb(i) and not (entry ? 'autoClosed')
       and jsonb_array_length(entry->'gross')=18 and not exists(
        select 1 from jsonb_array_elements_text(entry->'gross') g where coalesce(g,'') !~ '^[0-9]+$'))
       is not true then raise exception 'GGC_ENTRY_HISTORY'; end if;
   end if;
 end if;
 return new;
end $$;
revoke all on function private.ggc_eclectic_entry_guard() from public;

-- The ordinary authenticated record policy stays in force. The trigger checks
-- group administrator authority and writes the audit within the same transaction.
create or replace function public.ggc_amend_eclectic_score(p_card_id text,p_schedule_id text,p_hole integer,p_expected_score integer,p_score integer)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare card public.ggc_records%rowtype; pos int; old_score text; new_data jsonb;
begin
 if p_hole is null or p_hole not between 1 and 18 or p_score is null or p_score not between 0 and 99
    or p_expected_score is null or p_expected_score not between 0 and 99
    or p_score=p_expected_score then raise exception 'GGC_ENTRY_CORRECTION_INVALID'; end if;
 select * into card from public.ggc_records where kind='cards' and record_id=p_card_id and not deleted for update;
 if not found then raise exception 'GGC_ACCESS_DENIED'; end if;
 if not (card.data ? 'eclecticStarts') then raise exception 'GGC_ENTRY_CORRECTION_INVALID'; end if;
 select ordinality::int-1 into pos from jsonb_array_elements(card.data->'eclecticRounds') with ordinality d(value,ordinality)
   where value->>'scheduleId'=p_schedule_id;
 if pos is null then raise exception 'GGC_ENTRY_CORRECTION_INVALID'; end if;
 old_score:=card.data#>>array['eclecticRounds',pos::text,'gross',(p_hole-1)::text];
 if old_score is distinct from p_expected_score::text then raise exception 'GGC_VERSION_CONFLICT'; end if;
 new_data:=jsonb_set(card.data,array['eclecticRounds',pos::text,'gross',(p_hole-1)::text],to_jsonb(p_score),false);
 update public.ggc_records set data=new_data,version=version+1,updated_by=coalesce(auth.uid(),updated_by),updated_at=now()
  where kind='cards' and record_id=p_card_id and version=card.version and not deleted
  returning data into new_data;
 if not found then raise exception 'GGC_VERSION_CONFLICT'; end if;
 return new_data;
end $$;
revoke all on function public.ggc_amend_eclectic_score(text,text,integer,integer,integer) from public,anon;
grant execute on function public.ggc_amend_eclectic_score(text,text,integer,integer,integer) to authenticated;
