-- Protect cancellation records from stale clients: cash is never removed by
-- deleting a competition, paid daily schedules cannot silently reopen, and
-- a cancelled day cannot accept a late start or score from an old client.
create or replace function private.ggc_cancellation_guard()
returns trigger language plpgsql security definer set search_path='' as $$
declare
 c jsonb; receipt jsonb; previous jsonb; d jsonb; uid text;
 has_receipts boolean:=false; has_payouts boolean:=false;
 new_cancellation boolean:=false; cancellation_refunds jsonb; old_refunds jsonb;
 refund jsonb; max_amount numeric; total_amount numeric;
begin
 if tg_op<>'INSERT' and old.kind='comps' and not old.deleted then
  c:=old.data;
  if c->>'leagueId' is null and c->>'matchplaySeriesId' is null
     and c->>'teamEventId' is null and c->>'interClubSeriesId' is null then
   for receipt in select value from jsonb_each(coalesce(c->'competitionReceipts','{}'))
       union all select value from jsonb_each(coalesce(c->'dailyReceipts','{}')) loop
    has_receipts:=has_receipts or coalesce((receipt->>'paid')::numeric,0)>0
      or coalesce((receipt->>'paidOut')::numeric,0)>0
      or coalesce(jsonb_array_length(receipt->'days'),0)>0
      or coalesce(jsonb_array_length(receipt->'refunds'),0)>0;
    has_payouts:=has_payouts or coalesce((receipt->>'paidOut')::numeric,0)>0;
   end loop;
   if has_receipts and (tg_op='DELETE' or new.deleted) then
    raise exception 'GGC_FINANCIAL_HISTORY_PROTECTED';
   end if;
   if tg_op='UPDATE' and not new.deleted then
    new_cancellation:=new.data->>'status'='cancelled' and c->>'status' is distinct from 'cancelled';
    if has_receipts and c->>'status'='cancelled' and new.data->>'status' is distinct from 'cancelled' then
      raise exception 'GGC_CANCELLED_ACCOUNT_PROTECTED';
    end if;
    if c->>'status'='cancelled' and has_receipts then
     for uid,previous in select key,value from jsonb_each(coalesce(c->'competitionReceipts','{}')) loop
      receipt:=new.data->'competitionReceipts'->uid;
      if receipt is null or (receipt-'refunds') is distinct from (previous-'refunds')
         or not coalesce(receipt->'refunds','[]') @> coalesce(previous->'refunds','[]') then
       raise exception 'GGC_CANCELLED_ACCOUNT_PROTECTED';
      end if;
     end loop;
    end if;
    if c ? 'dailyEntryPence' then
     for d in select value from jsonb_array_elements(coalesce(c->'roundSchedule','[]')) where value->'cancelled'='true'::jsonb loop
      if not exists(select 1 from jsonb_array_elements(coalesce(new.data->'roundSchedule','[]')) w
       where w->>'id'=d->>'id' and w->'cancelled'='true'::jsonb) then
       raise exception 'GGC_CANCELLED_DAY_PROTECTED';
      end if;
     end loop;
     if exists(select 1 from jsonb_array_elements(coalesce(new.data->'roundSchedule','[]')) w
       where w->'cancelled'='true'::jsonb and not exists(select 1 from jsonb_array_elements(coalesce(c->'roundSchedule','[]')) p where p->>'id'=w->>'id' and p->'cancelled'='true'::jsonb)) then
       new_cancellation:=true;
     end if;
     -- Day refunds are append-only and must relate to a paid, cancelled day.
     for uid,previous in select key,value from jsonb_each(coalesce(c->'dailyReceipts','{}')) loop
      receipt:=new.data->'dailyReceipts'->uid;
      old_refunds:=coalesce(previous->'refunds','[]');
      cancellation_refunds:=coalesce(receipt->'refunds','[]');
      if (c->>'status'='cancelled' or exists(select 1 from jsonb_array_elements(coalesce(c->'roundSchedule','[]')) w where w->'cancelled'='true'::jsonb))
         and (not coalesce(receipt->'days','[]') @> coalesce(previous->'days','[]')
           or coalesce((receipt->>'paidOut')::numeric,0)<coalesce((previous->>'paidOut')::numeric,0)) then
       raise exception 'GGC_DAILY_REFUND_PROTECTED';
      end if;
      if old_refunds is distinct from cancellation_refunds or
         (jsonb_array_length(old_refunds)>0 and previous->'days' is distinct from receipt->'days') then
       if not cancellation_refunds @> old_refunds
          or not coalesce(receipt->'days','[]') @> coalesce(previous->'days','[]')
          or (auth.uid() is not null and not private.ggc_public_competition_admin(old.record_id)) then
         raise exception 'GGC_DAILY_REFUND_PROTECTED';
       end if;
       max_amount:=coalesce((c->>'dailyEntryPence')::numeric,0)+coalesce((c->>'runningCostPence')::numeric,0);
       if (select count(distinct r->>'id') from jsonb_array_elements(cancellation_refunds) r)<>jsonb_array_length(cancellation_refunds) then
         raise exception 'GGC_DAILY_REFUND_DUPLICATE';
       end if;
       for refund in select value from jsonb_array_elements(cancellation_refunds) loop
        if not (old_refunds @> jsonb_build_array(refund)) then
         if (not (coalesce(previous->'days','[]') ? (refund->>'dayId')))
           or not exists(select 1 from jsonb_array_elements(new.data->'roundSchedule') w
                  where w->>'id'=refund->>'dayId' and (w->'cancelled'='true'::jsonb or new.data->>'status'='cancelled'))
           or (refund->>'amount') is null or (refund->>'amount')::numeric<=0 then
           raise exception 'GGC_DAILY_REFUND_INVALID';
         end if;
        end if;
        select sum((r->>'amount')::numeric) into total_amount from jsonb_array_elements(cancellation_refunds) r where r->>'dayId'=refund->>'dayId';
        if total_amount>max_amount then raise exception 'GGC_DAILY_REFUND_EXCEEDS_PAID'; end if;
       end loop;
      end if;
     end loop;
    end if;
    if new_cancellation and has_payouts then raise exception 'GGC_RECONCILE_PAYOUTS_FIRST'; end if;
    if new_cancellation and (has_receipts or c ? 'dailyEntryPence') and auth.uid() is not null and not private.ggc_public_competition_admin(old.record_id) then
      raise exception 'GGC_GROUP_ADMIN_REQUIRED';
    end if;
    -- A stale client or merge cannot remove receipts at the point of cancellation.
    if new_cancellation and (c->'competitionReceipts' is distinct from new.data->'competitionReceipts'
       or c->'dailyReceipts' is distinct from new.data->'dailyReceipts') then
       raise exception 'GGC_REVIEW_CHANGED_PAYMENTS';
    end if;
   end if;
  end if;
 end if;
 if tg_op='DELETE' then return old; end if;
 if new.kind='cards' and not new.deleted and new.data ? 'eclecticStarts' then
  select data into c from public.ggc_records where kind='comps' and record_id=new.data->>'compId' and not deleted for share;
  if exists(select 1 from jsonb_array_elements(coalesce(c->'roundSchedule','[]')) w
     where w->>'id'=new.data->>'eclecticDayId' and w->'cancelled'='true'::jsonb) then
     raise exception 'GGC_DAY_CANCELLED';
  end if;
 end if;
 return new;
end $$;
revoke all on function private.ggc_cancellation_guard() from public,anon,authenticated;
create trigger ggc_cancellation_guard before insert or update or delete on public.ggc_records
for each row execute function private.ggc_cancellation_guard();
