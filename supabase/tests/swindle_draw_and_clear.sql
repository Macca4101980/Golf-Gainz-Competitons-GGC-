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
 d:=jsonb_build_array(jsonb_build_object('id','g1','captainId',ids[1],'playerIds',to_jsonb(ids[1:3])),jsonb_build_object('id','g2','captainId',ids[4],'playerIds',to_jsonb(ids[4:6])));
 c:=jsonb_build_object('id',g||'-c','societyId',g,'leagueId',g||'-l','name','QA Swindle','swindlePlayerIds',to_jsonb(ids),'swindleDraw',d);
 insert into public.ggc_records(kind,record_id,data,owner_id) values('comps',g||'-c',c,uid);
 update public.ggc_records set data=data||jsonb_build_object('swindleDrawRevision',rev) where kind='comps' and record_id=g||'-c';
 select count(*) into n from public.ggc_group_updates where group_id=g and event_key like 'swindle-draw:%';
 if n<>6 then raise exception 'QA_EXPECTED_SIX_NOTICES %',n;end if;
 if exists(select 1 from public.ggc_group_updates where group_id=g and event_key like 'swindle-draw:%' and (audience<>'member' or target_player_id is null or body not like '%QA Swindle%'))then raise exception 'QA_PRIVATE_RECIPIENTS';end if;
 update public.ggc_records set data=jsonb_set(data,'{swindleDraw,0,teeTime}','"09:00"') where kind='comps' and record_id=g||'-c';
 if (select count(*) from public.ggc_group_updates where group_id=g and event_key like 'swindle-draw:%')<>6 then raise exception 'QA_DUPLICATE_NOTICES';end if;
 begin update public.ggc_records set data=jsonb_set(data,'{swindleDrawRevision}','"bad"') where kind='comps' and record_id=g||'-c';raise exception 'QA_EXPECTED_REJECTION';exception when others then if sqlerrm='QA_EXPECTED_REJECTION' then raise;end if;end;

 -- A redraw hides the superseded notices but creates a new ordered private list.
 update public.ggc_records set data=data||jsonb_build_object('swindleDrawRevision',gen_random_uuid()::text) where kind='comps' and record_id=g||'-c';
 if (select count(*) from public.ggc_group_updates where group_id=g and event_key like 'swindle-draw:%' and deleted_at is null)<>6 then raise exception 'QA_REDRAW_VISIBLE_COUNT';end if;
 if not exists(select 1 from public.ggc_group_updates where group_id=g and target_player_id=ids[2] and deleted_at is null and position('QA Golfer 2' in body)<position('QA Golfer 3' in body))then raise exception 'QA_ORDER_CHANGED';end if;
 perform public.ggc_dismiss_all_group_updates();
 if not exists(select 1 from public.ggc_group_update_reads rr join public.ggc_group_updates u on u.id=rr.update_id where u.group_id=g and u.target_player_id=actor and rr.player_id=actor and rr.dismissed_at is not null)then raise exception 'QA_CLEAR_MISSING';end if;
 if exists(select 1 from public.ggc_group_update_reads rr join public.ggc_group_updates u on u.id=rr.update_id where u.group_id=g and rr.player_id<>actor and rr.dismissed_at is not null)then raise exception 'QA_CLEARED_OTHER_PLAYER';end if;
 if (select count(*) from public.ggc_group_updates where group_id=g and event_key like 'swindle-draw:%' and deleted_at is null)<>6 then raise exception 'QA_GLOBAL_DELETION';end if;
 insert into public.ggc_records(kind,record_id,data,owner_id) values('cards',g||'-card',jsonb_build_object('id',g||'-card','compId',g||'-c','playerId',actor,'gross',jsonb_build_array(4)),uid);
 begin update public.ggc_records set data=data||jsonb_build_object('swindleDrawRevision',gen_random_uuid()::text) where kind='comps' and record_id=g||'-c';raise exception 'QA_EXPECTED_LOCK';exception when others then if sqlerrm<>'GGC_DRAW_LOCKED_AFTER_SCORING' then raise;end if;end;
 perform set_config('request.jwt.claim.sub','',true);
 begin perform public.ggc_dismiss_all_group_updates();raise exception 'QA_EXPECTED_AUTH';exception when others then if sqlerrm<>'GGC_GROUP_MEMBER_REQUIRED' then raise;end if;end;
end $qa$;
select 'PASS ordered private groups, redraw replacement, save idempotence, scoring lock, personal clear-all and authentication' as result;
rollback;
