-- Isolated database only; no fixture survives the rollback.
begin;
insert into auth.users(id,email,email_confirmed_at,created_at,updated_at) values('00000000-0000-4000-a000-000000002001','merge-regression@example.invalid',now(),now(),now());
insert into public.ggc_records(kind,record_id,data,owner_id) values
 ('players','qa-identity-old','{"id":"qa-identity-old","name":"QA old","hi":24.9,"unclaimed":true,"placeholder":true}','5630395f-6cea-4109-9bac-e8f4bae34dfd'),
 ('players','qa-identity-new','{"id":"qa-identity-new","name":"QA new","hi":24.9,"authUserId":"00000000-0000-4000-a000-000000002001"}','00000000-0000-4000-a000-000000002001'),
 ('societies','qa-identity-group','{"id":"qa-identity-group","name":"QA identities","ownerId":"5630395f-6cea-4109-9bac-e8f4bae34dfd","members":["5630395f-6cea-4109-9bac-e8f4bae34dfd","qa-identity-old","qa-identity-new"],"admins":["5630395f-6cea-4109-9bac-e8f4bae34dfd","qa-identity-old"]}','5630395f-6cea-4109-9bac-e8f4bae34dfd'),
 ('comps','qa-identity-comp','{"id":"qa-identity-comp","societyId":"qa-identity-group","name":"QA competition","entries":["qa-identity-old","qa-identity-new"],"pairs":[{"ids":["qa-identity-old","peer"]}],"roundGroups":[{"id":"qa-round","playerIds":["qa-identity-old","5630395f-6cea-4109-9bac-e8f4bae34dfd"]}],"holePars":[4,4,4]}','5630395f-6cea-4109-9bac-e8f4bae34dfd'),
 ('leagues','qa-identity-league','{"id":"qa-identity-league","societyId":"qa-identity-group","teams":[{"id":"qa-team","memberIds":["qa-identity-old","peer"]}],"startingHandicaps":{"qa-identity-old":23.9},"moneyPaidIn":{"qa-identity-old":true},"moneyPaymentsById":{"payment":{"playerId":"qa-identity-old","amountPence":1000}}}','5630395f-6cea-4109-9bac-e8f4bae34dfd'),
 ('cards','qa-identity-card','{"id":"qa-identity-card","societyId":"qa-identity-group","compId":"qa-identity-comp","playerId":"qa-identity-old","scores":[4,4,4,0,5],"hi":24.9,"playingHandicap":22}','5630395f-6cea-4109-9bac-e8f4bae34dfd');
insert into public.ggc_group_memberships(group_id,player_id,role) values
 ('qa-identity-group','5630395f-6cea-4109-9bac-e8f4bae34dfd','owner'),
 ('qa-identity-group','qa-identity-old','admin'),('qa-identity-group','qa-identity-new','member');
select private.ggc_merge_registered_identity('qa-identity-old','qa-identity-new','qa-identity-test-20261202');
do $test$
declare v jsonb;
begin
 if not exists(select 1 from public.ggc_group_memberships where group_id='qa-identity-group' and player_id='qa-identity-new' and role='admin') then raise exception 'TEST_FAILED: strongest role lost'; end if;
 if exists(select 1 from public.ggc_group_memberships where player_id='qa-identity-old') then raise exception 'TEST_FAILED: old membership retained'; end if;
 select data into v from public.ggc_records where kind='cards' and record_id='qa-identity-card';
 if v->>'playerId'<>'qa-identity-new' or v->'scores'<>'[4,4,4,0,5]'::jsonb or v->>'playingHandicap'<>'22' then raise exception 'TEST_FAILED: card changed'; end if;
 select data into v from public.ggc_records where kind='leagues' and record_id='qa-identity-league';
 if v->'startingHandicaps'->>'qa-identity-new'<>'23.9' or v->'moneyPaidIn'->>'qa-identity-new'<>'true' or v->'moneyPaymentsById'->'payment'->>'amountPence'<>'1000' then raise exception 'TEST_FAILED: handicap or payment changed'; end if;
 select data into v from public.ggc_records where kind='comps' and record_id='qa-identity-comp';
 if v->'entries'<>'["qa-identity-new"]'::jsonb or v->'holePars'<>'[4,4,4]'::jsonb then raise exception 'TEST_FAILED: roster dedup changed numeric arrays'; end if;
 if not exists(select 1 from public.ggc_records where kind='appFields' and data->>'field'='identityLink' and data->>'subjectId'='qa-identity-old' and data->>'value'='qa-identity-new') then raise exception 'TEST_FAILED: client alias absent'; end if;
end $test$;
-- A stale cache cannot reactivate the player or put the old ID back in a team.
update public.ggc_records set deleted=false,data='{"id":"qa-identity-old","name":"Stale cache"}' where kind='players' and record_id='qa-identity-old';
update public.ggc_records set data=jsonb_set(data,'{entries}','["qa-identity-old"]') where kind='comps' and record_id='qa-identity-comp';
do $test$ begin
 if exists(select 1 from public.ggc_records where kind='players' and record_id='qa-identity-old' and (not deleted or data->>'mergedInto'<>'qa-identity-new')) then raise exception 'TEST_FAILED: stale profile restored'; end if;
 if exists(select 1 from public.ggc_records where kind='comps' and record_id='qa-identity-comp' and data->'entries' ? 'qa-identity-old') then raise exception 'TEST_FAILED: stale roster restored'; end if;
end $test$;
-- The registered golfer can reopen the migrated card and save an old cached
-- playerId through the normal RPC without broadening permissions.
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-a000-000000002001',true);
do $test$
declare c record; v bigint;
begin
 select * into c from public.ggc_records where kind='cards' and record_id='qa-identity-card';
 if c.record_id is null then raise exception 'TEST_FAILED: registered golfer cannot reopen card'; end if;
 v:=public.ggc_save_record('cards',c.record_id,jsonb_set(c.data,'{playerId}','"qa-identity-old"'),c.version,false);
 if v<>c.version+1 then raise exception 'TEST_FAILED: saved card version wrong'; end if;
 if not exists(select 1 from public.ggc_records where kind='cards' and record_id=c.record_id and data->>'playerId'='qa-identity-new') then raise exception 'TEST_FAILED: stale save lost canonical identity'; end if;
end $test$;
reset role;
select 'PASS: identity merge preserves scores, handicaps, payments, roles; registered reopen/save and stale-device protection' as result;
rollback;
