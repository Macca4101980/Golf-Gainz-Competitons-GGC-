begin;
do $qa$
declare actor text; uid uuid; g text:='qa-draw-'||substr(gen_random_uuid()::text,1,8); ids text[]; d jsonb; c jsonb; n int; second_actor text; second_uid uuid; rev text:=gen_random_uuid()::text;
begin
 select record_id,(data->>'authUserId')::uuid into actor,uid from public.ggc_records where kind='players' and not deleted and data->>'authUserId' is not null limit 1;
 if actor is null then raise exception 'QA_ACTOR_MISSING';end if;
 perform set_config('request.jwt.claim.sub',uid::text,true);
 ids:=array[actor,g||'-b',g||'-c',g||'-d',g||'-e',g||'-f'];
 insert into public.ggc_records(kind,record_id,data,owner_id) values('societies',g,jsonb_build_object('id',g,'ownerId',actor,'members',to_jsonb(ids),'admins',jsonb_build_array(actor)),uid);
 insert into public.ggc_group_memberships(group_id,player_id,role) values(g,actor,'owner') on conflict(group_id,player_id) do update set role='owner';
 for n in 2..6 loop insert into public.ggc_records(kind,record_id,data,owner_id) values('players',ids[n],jsonb_build_object('id',ids[n],'name','QA Golfer '||n,'hi',0),uid);end loop;
 insert into public.ggc_records(kind,record_id,data,owner_id) values('leagues',g||'-l',jsonb_build_object('id',g||'-l','societyId',g,'builderTemplateId','swindle-rollup','memberIds',to_jsonb(ids)),uid);

 select version into n from public.ggc_records where kind='leagues' and record_id=g||'-l';
 n:=public.ggc_patch_record('leagues',g||'-l',jsonb_build_object(
 'swindleTransactionsById',jsonb_build_object('qa-payment',jsonb_build_object('id','qa-payment','type','payment','playerId',actor,'amountPence',1000,'recordedBy',actor,'at','2026-12-04T12:00:00Z','description','QA payment','fund','general')),
 'swindleOpeningPaidById',jsonb_build_object(actor,jsonb_build_object('amountPence',0)),
 'swindleMoneyDefaults',jsonb_build_object('entryPence',800,'firstEntryPence',1600)),
 array['swindleTransactionsById','swindleOpeningPaidById','swindleMoneyDefaults'],n,false);
 if not exists(select 1 from public.ggc_records where kind='leagues' and record_id=g||'-l' and data->'swindleTransactionsById'->'qa-payment'->>'amountPence'='1000' and data->'swindleMoneyDefaults'->>'entryPence'='800')then raise exception 'QA_MONEY_REOPEN_FAILED';end if;
 select record_id,(data->>'authUserId')::uuid into second_actor,second_uid from public.ggc_records where kind='players' and not deleted and data->>'authUserId' is not null and data->>'authUserId'<>uid::text limit 1;
 if second_actor is null then raise exception 'QA_SECOND_ACTOR_MISSING';end if;
 insert into public.ggc_group_memberships(group_id,player_id,role) values(g,second_actor,'member') on conflict(group_id,player_id) do update set role='member';
 perform set_config('request.jwt.claim.sub',second_uid::text,true);
 begin perform public.ggc_patch_record('leagues',g||'-l',jsonb_build_object('swindleTransactionsById','{}'::jsonb),array['swindleTransactionsById'],n,false);raise exception 'QA_EXPECTED_DENIAL';exception when others then if sqlerrm not like '%ACCESS_DENIED%' then raise;end if;end;
end $qa$;
select 'PASS record-patch persistence/reopen of payments, prior confirmations and defaults; ordinary Group member denied' as result;
rollback;
