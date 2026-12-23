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
