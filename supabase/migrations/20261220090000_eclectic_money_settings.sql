-- Validate money in pennies; legacy £3 events retain their equal three pots.
create or replace function private.ggc_valid_eclectic_money(c jsonb) returns boolean
language plpgsql immutable set search_path='' as $$
declare settings jsonb; pot jsonb; k text; fee numeric; total numeric:=0; value numeric;
begin
 if jsonb_typeof(c->'dailyEntryPence') is distinct from 'number' then return false; end if;
 fee:=(c->>'dailyEntryPence')::numeric;
 if fee<>trunc(fee) or fee<1 or fee>100000 then return false; end if;
 if not (c ? 'eclecticMoney') then return fee=300; end if;
 settings:=c->'eclecticMoney';
 if jsonb_typeof(settings->'allowMultiple') is distinct from 'boolean'
    or coalesce(settings->>'ties','') not in ('share','countback') then return false; end if;
 foreach k in array array['front9','back9','overall'] loop
  pot:=settings->'pots'->k;
  if jsonb_typeof(pot->'pence') is distinct from 'number' or jsonb_typeof(pot->'places') is distinct from 'array'
    then return false; end if;
  value:=(pot->>'pence')::numeric;
  if value<>trunc(value) or value<0 or value>100000 or jsonb_array_length(pot->'places')<>3 then return false; end if;
  total:=total+value;
  if exists(select 1 from jsonb_array_elements(pot->'places') p where jsonb_typeof(p)<>'number') then return false; end if;
  if exists(select 1 from jsonb_array_elements_text(pot->'places') p where p::numeric<>trunc(p::numeric) or p::numeric<0 or p::numeric>100)
    or (select sum(p::numeric) from jsonb_array_elements_text(pot->'places') p)<>100
    or (pot#>>'{places,0}')::numeric=0
    or ((pot#>>'{places,2}')::numeric>0 and (pot#>>'{places,1}')::numeric=0) then return false; end if;
 end loop;
 return total=fee;
exception when others then return false;
end $$;
revoke all on function private.ggc_valid_eclectic_money(jsonb) from public;

create or replace function private.ggc_eclectic_entry_guard() returns trigger
language plpgsql security definer set search_path='' as $$
declare
 c jsonb; w jsonb; prior jsonb; starts jsonb; history jsonb; entry jsonb;
 at_time timestamptz; n integer; i integer; day_id text; previous_date date;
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
      and exists(select 1 from unnest(array['dailyEntryPence','course','tee','courseSnapshot','eclecticScoring','eclecticRounds','handicapAllowance']) k
                 where c->k is distinct from old.data->k)
      or (exists(select 1 from public.ggc_records where kind='cards' and not deleted and data->>'compId'=new.record_id)
       and coalesce(c->'eclecticMoney','{"allowMultiple":true,"ties":"share","pots":{"front9":{"pence":100,"places":[100,0,0]},"back9":{"pence":100,"places":[100,0,0]},"overall":{"pence":100,"places":[100,0,0]}}}'::jsonb) is distinct from coalesce(old.data->'eclecticMoney','{"allowMultiple":true,"ties":"share","pots":{"front9":{"pence":100,"places":[100,0,0]},"back9":{"pence":100,"places":[100,0,0]},"overall":{"pence":100,"places":[100,0,0]}}}'::jsonb))
      then raise exception 'GGC_ENTRY_LOCKED'; end if;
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
