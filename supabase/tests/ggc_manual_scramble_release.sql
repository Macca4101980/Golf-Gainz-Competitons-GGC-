-- Isolated test project only. Synthetic users and records; rollback everything.
begin;
insert into auth.users(id,email) values
('aa280000-0000-4000-8000-000000000001','qa-provisional-admin@example.invalid'),
('aa280000-0000-4000-8000-000000000002','qa-provisional-a@example.invalid'),
('aa280000-0000-4000-8000-000000000003','qa-provisional-b@example.invalid');
insert into public.ggc_records(kind,record_id,data,owner_id,updated_by) values
('players','qa-provisional-admin','{"id":"qa-provisional-admin","name":"QA Admin","authUserId":"aa280000-0000-4000-8000-000000000001"}','aa280000-0000-4000-8000-000000000001','aa280000-0000-4000-8000-000000000001'),
('players','qa-provisional-a','{"id":"qa-provisional-a","name":"QA A","authUserId":"aa280000-0000-4000-8000-000000000002"}','aa280000-0000-4000-8000-000000000002','aa280000-0000-4000-8000-000000000002'),
('players','qa-provisional-b','{"id":"qa-provisional-b","name":"QA B","authUserId":"aa280000-0000-4000-8000-000000000003"}','aa280000-0000-4000-8000-000000000003','aa280000-0000-4000-8000-000000000003'),
('societies','qa-provisional-group','{"id":"qa-provisional-group","ownerId":"qa-provisional-admin","admins":["qa-provisional-admin"],"members":["qa-provisional-admin","qa-provisional-a","qa-provisional-b"],"publicLeaderboardsEnabled":true}','aa280000-0000-4000-8000-000000000001','aa280000-0000-4000-8000-000000000001'),
('comps','qa-provisional-comp','{"id":"qa-provisional-comp","societyId":"qa-provisional-group","name":"QA Scramble","format":"scramble","status":"live","entries":["qa-provisional-admin","qa-provisional-a","qa-provisional-b"],"roundGroups":[{"id":"a","playerIds":["qa-provisional-a","qa-provisional-b"],"teamGross":[4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4]}],"resultsEmbargo":{"enabled":true,"releaseMode":"manual","releaseAt":"9999-12-31T23:59:59.000Z","visibleThroughHole":15}}','aa280000-0000-4000-8000-000000000001','aa280000-0000-4000-8000-000000000001');
insert into public.ggc_group_memberships(group_id,player_id,role) values('qa-provisional-group','qa-provisional-admin','owner'),('qa-provisional-group','qa-provisional-a','member'),('qa-provisional-group','qa-provisional-b','member');
set local role authenticated;
select set_config('request.jwt.claim.sub','aa280000-0000-4000-8000-000000000002',true);
do $$declare d jsonb; v bigint; begin
 select data into d from public.ggc_records where kind='comps' and record_id='qa-provisional-comp';
 v:=public.ggc_patch_record('comps','qa-provisional-comp',jsonb_build_object('roundGroups',jsonb_set(d->'roundGroups','{0,teamGross,17}','5')),array['roundGroups'],1,false);
 if v<>2 then raise exception 'First scorer save failed';end if;
 begin perform public.ggc_patch_record('comps','qa-provisional-comp','{"resultsEmbargo":{"enabled":false}}',array['resultsEmbargo'],2,false);raise exception 'Member released results';exception when others then if sqlerrm<>'GGC_ACCESS_DENIED' then raise;end if;end;
end $$;
select set_config('request.jwt.claim.sub','aa280000-0000-4000-8000-000000000003',true);
do $$declare d jsonb;v bigint; begin
 select data into d from public.ggc_records where kind='comps' and record_id='qa-provisional-comp';
 if d#>>'{roundGroups,0,teamGross,17}'<>'5' then raise exception 'Reopen lost score';end if;
 begin perform public.ggc_patch_record('comps','qa-provisional-comp',jsonb_build_object('roundGroups',jsonb_set(d->'roundGroups','{0,teamGross,16}','3')),array['roundGroups'],1,false);raise exception 'Stale second scorer overwrote first';exception when others then if sqlerrm<>'GGC_VERSION_CONFLICT' then raise;end if;end;
 v:=public.ggc_patch_record('comps','qa-provisional-comp',jsonb_build_object('roundGroups',jsonb_set(d->'roundGroups','{0,teamGross,16}','3')),array['roundGroups'],2,false);
 if v<>3 then raise exception 'Second scorer save failed';end if;
end $$;
select set_config('request.jwt.claim.sub','aa280000-0000-4000-8000-000000000001',true);
do $$declare d jsonb;v bigint;answer jsonb; begin
 select data into d from public.ggc_records where kind='comps' and record_id='qa-provisional-comp';
 if d#>>'{roundGroups,0,teamGross,16}'<>'3' or d#>>'{roundGroups,0,teamGross,17}'<>'5' then raise exception 'Admin reopen lost scores';end if;
 answer:=public.ggc_manage_public_share('qa-provisional-comp','publish',encode(extensions.digest(repeat('q',64),'sha256'),'hex'),'{"visibleThrough":15,"provisional":true,"rows":[{"memberIds":["qa-provisional-a","qa-provisional-b"],"result":"60 net","complete":15}]}',0);
 if answer->>'enabled' is distinct from 'true' then raise exception 'Provisional public share failed';end if;
 v:=public.ggc_patch_record('comps','qa-provisional-comp',jsonb_build_object('resultsEmbargo',jsonb_set(d->'resultsEmbargo','{releaseAt}',to_jsonb(now()::text))),array['resultsEmbargo'],3,false);
 if v<>4 then raise exception 'Admin release failed';end if;
 select data into d from public.ggc_records where kind='comps' and record_id='qa-provisional-comp';
 if d#>>'{roundGroups,0,teamGross,16}'<>'3' or d#>>'{roundGroups,0,teamGross,17}'<>'5' then raise exception 'Release changed saved scores';end if;
 answer:=public.ggc_manage_public_share('qa-provisional-comp','refresh',null,'{"visibleThrough":18,"provisional":false,"rows":[{"memberIds":["qa-provisional-a","qa-provisional-b"],"result":"72 net","complete":18}]}',1);
 if answer->>'version' is distinct from '2' then raise exception 'Final public share failed';end if;
end $$;
reset role;
rollback;
select 'Authenticated scorer A/B version, reopening, member denial, admin release and public-share checks passed; fixtures rolled back' as result;
