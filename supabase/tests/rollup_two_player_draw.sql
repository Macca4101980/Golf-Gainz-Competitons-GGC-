begin;
do $qa$
declare actor text; uid uuid; g text:='qa-draw-'||substr(gen_random_uuid()::text,1,8); ids text[]; d jsonb; c jsonb; n int; rev text:=gen_random_uuid()::text;
begin
 select record_id,(data->>'authUserId')::uuid into actor,uid from public.ggc_records where kind='players' and not deleted and data->>'authUserId' is not null limit 1;
 if actor is null then raise exception 'QA_ACTOR_MISSING';end if;
 perform set_config('request.jwt.claim.sub',uid::text,true);
 ids:=array[actor,g||'-b',g||'-c',g||'-d',g||'-e',g||'-f'];
 insert into public.ggc_records(kind,record_id,data,owner_id) values('societies',g,jsonb_build_object('id',g,'ownerId',actor,'members',to_jsonb(ids),'admins',jsonb_build_array(actor)),uid);
 insert into public.ggc_group_memberships(group_id,player_id,role) values(g,actor,'owner') on conflict(group_id,player_id) do update set role='owner';
 for n in 2..6 loop insert into public.ggc_records(kind,record_id,data,owner_id) values('players',ids[n],jsonb_build_object('id',ids[n],'name','QA Golfer '||n,'hi',0),uid);end loop;
 insert into public.ggc_records(kind,record_id,data,owner_id) values('leagues',g||'-l',jsonb_build_object('id',g||'-l','societyId',g,'builderTemplateId','swindle-rollup','memberIds',to_jsonb(ids)),uid);

 d:=jsonb_build_array(jsonb_build_object('id','two','captainId',ids[1],'playerIds',to_jsonb(ids[1:2])));
 c:=jsonb_build_object('id',g||'-c','societyId',g,'leagueId',g||'-l','name','QA Roll-up','swindlePlayerIds',to_jsonb(ids[1:2]),'swindleDraw',d,'swindleDrawRevision',rev);
 insert into public.ggc_records(kind,record_id,data,owner_id) values('comps',g||'-c',c,uid);
 if (select count(*) from public.ggc_group_updates where group_id=g and event_key like 'swindle-draw:%')<>2 then raise exception 'QA_TWO_PLAYER_NOTIFICATIONS_FAILED';end if;
end $qa$;
select 'PASS a two-player Roll-up draw persists and privately notifies exactly the two selected golfers' as result;
rollback;
