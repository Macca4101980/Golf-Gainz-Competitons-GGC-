begin;
do $t$ begin
 if has_function_privilege('authenticated','public.ggc_builder_progression_snapshot()','EXECUTE') or has_function_privilege('anon','public.ggc_apply_builder_progression(text,jsonb)','EXECUTE') then raise exception 'Worker RPCs exposed to browser';end if;
end;$t$;
set local role service_role;
do $t$ declare snap jsonb;begin
 snap:=public.ggc_builder_progression_snapshot();
 if public.ggc_apply_builder_progression(snap->>'fingerprint','[]')<>0 then raise exception 'Empty batch wrote records';end if;
 begin perform public.ggc_apply_builder_progression('stale-fingerprint','[]');raise exception 'STALE_ALLOWED';exception when others then if sqlerrm<>'GGC_VERSION_CONFLICT' then raise;end if;end;
 begin perform public.ggc_apply_builder_progression(snap->>'fingerprint','[{"kind":"cards","id":"forbidden-card","owner_id":"00000000-0000-4000-a000-000000004101","data":{"id":"forbidden-card"}}]');raise exception 'CARD_WRITE_ALLOWED';exception when others then if sqlerrm<>'GGC_INVALID_PROGRESSION_RECORD' then raise;end if;end;
end;$t$;
reset role;
select 'PASS: worker functions private to service role; stale batches rejected; empty batches do not write; worker cannot write scorecards' as result;
rollback;
