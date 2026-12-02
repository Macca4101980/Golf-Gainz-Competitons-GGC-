begin;
-- Disposable authentication rows, no credentials/emails sent and no live users changed.
insert into auth.users(id,email,email_confirmed_at,created_at,updated_at) values
 ('00000000-0000-4000-a000-000000001001','owner-fixture@example.invalid',null,now(),now()),
 ('00000000-0000-4000-a000-000000001002','Claim-Fixture@example.invalid',null,now(),now()),
 ('00000000-0000-4000-a000-000000001003','plain-fixture@example.invalid',null,now(),now()),
 ('00000000-0000-4000-a000-000000001004','source-fixture@example.invalid',null,now(),now());
insert into public.ggc_records(kind,record_id,data,owner_id) values
 ('players','verified-owner','{"id":"verified-owner","name":"Admin","authUserId":"00000000-0000-4000-a000-000000001001","hi":10}','00000000-0000-4000-a000-000000001001'),
 ('players','verified-placeholder','{"id":"verified-placeholder","name":"Claimed golfer","email":" claim-fixture@EXAMPLE.invalid ","hi":24.9,"unclaimed":true,"placeholder":true,"claimToken":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","invitePreparedAt":"2026-12-02T16:00:00Z"}','00000000-0000-4000-a000-000000001001'),
 ('players','plain-placeholder','{"id":"plain-placeholder","name":"No email golfer","hi":5,"unclaimed":true,"placeholder":true}','00000000-0000-4000-a000-000000001001'),
 ('societies','verified-group','{"id":"verified-group","name":"Verified fixture","ownerId":"verified-placeholder","members":["verified-owner","verified-placeholder","plain-placeholder"],"admins":["verified-owner","verified-placeholder"]}','00000000-0000-4000-a000-000000001001'),
 ('leagues','verified-league','{"id":"verified-league","societyId":"verified-group","startingHandicaps":{"verified-placeholder":23.9},"teams":[{"id":"team","memberIds":["verified-placeholder"]}]}','00000000-0000-4000-a000-000000001001'),
 ('comps','verified-comp','{"id":"verified-comp","societyId":"verified-group","name":"Fixture competition","entries":["verified-placeholder"]}','00000000-0000-4000-a000-000000001001'),
 ('cards','verified-card','{"id":"verified-card","societyId":"verified-group","compId":"verified-comp","playerId":"verified-placeholder","gross":[4,4,0,5],"submitted":true}','00000000-0000-4000-a000-000000001001');
insert into public.ggc_group_memberships(group_id,player_id,role) values
 ('verified-group','verified-owner','admin'),('verified-group','verified-placeholder','owner'),('verified-group','plain-placeholder','member');
-- Unverified email never claims a profile.
do $t$ begin
 if exists(select 1 from public.ggc_records where kind='players' and record_id='verified-placeholder' and data->>'authUserId' is not null) then raise exception 'Unverified account claimed a golfer'; end if;
end $t$;
update auth.users set email_confirmed_at=now() where id in ('00000000-0000-4000-a000-000000001001','00000000-0000-4000-a000-000000001002','00000000-0000-4000-a000-000000001003','00000000-0000-4000-a000-000000001004');
do $t$ begin
 if not exists(select 1 from public.ggc_records where kind='players' and record_id='verified-placeholder' and data->>'authUserId'='00000000-0000-4000-a000-000000001002' and data->>'hi'='24.9') then raise exception 'Verified email did not retain original identity and handicap'; end if;
 if not exists(select 1 from public.ggc_records where kind='societies' and record_id='verified-group' and data->>'ownerId'='verified-placeholder') then raise exception 'Signup changed Group owner'; end if;
 if not exists(select 1 from public.ggc_records where kind='leagues' and record_id='verified-league' and data->'startingHandicaps'->>'verified-placeholder'='23.9') then raise exception 'Historic handicap changed'; end if;
 if not exists(select 1 from public.ggc_records where kind='cards' and record_id='verified-card' and data->'gross'='[4,4,0,5]'::jsonb) then raise exception 'Card changed'; end if;
end $t$;
-- Consumed personal links are idempotent only for their verified owner.
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-a000-000000001002',true);
select public.ggc_finish_verified_identity('aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa');
select set_config('request.jwt.claim.sub','00000000-0000-4000-a000-000000001003',true);
do $t$ begin
 begin perform public.ggc_finish_verified_identity('aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa');raise exception 'TEST_FAILED: another user reused the link';
 exception when others then if sqlerrm not like 'GGC_INVITATION_%' then raise; end if; end;
end $t$;
-- Email-free link is prepared by the group admin and preserves its stable ID.
select set_config('request.jwt.claim.sub','00000000-0000-4000-a000-000000001001',true);
create temp table qa_link as select public.ggc_prepare_golfer_signup_link('plain-placeholder') as response;
grant select on qa_link to authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-a000-000000001003',true);
select public.ggc_finish_verified_identity(response->>'token') from qa_link;
reset role;
do $t$ begin
 if not exists(select 1 from public.ggc_records where kind='players' and record_id='plain-placeholder' and data->>'authUserId'='00000000-0000-4000-a000-000000001003' and data->>'hi'='5') then raise exception 'Email-free claim failed'; end if;
end $t$;
-- An old client cannot create an auth-UUID duplicate of this stable profile.
insert into public.ggc_records(kind,record_id,data,owner_id) values('players','00000000-0000-4000-a000-000000001003','{"id":"00000000-0000-4000-a000-000000001003","authUserId":"00000000-0000-4000-a000-000000001003","name":"Stale profile"}','00000000-0000-4000-a000-000000001003');
do $t$ begin
 if exists(select 1 from public.ggc_records where kind='players' and record_id='00000000-0000-4000-a000-000000001003' and not deleted) then raise exception 'Stale client created duplicate'; end if;
end $t$;
-- Add a genuinely separate account/card and merge using service-only proof API.
insert into public.ggc_records(kind,record_id,data,owner_id) values('courses','verified-owned-course','{"id":"verified-owned-course","name":"Original course"}','00000000-0000-4000-a000-000000001004');
insert into public.ggc_records(kind,record_id,data,owner_id) values
 ('players','verified-source','{"id":"verified-source","authUserId":"00000000-0000-4000-a000-000000001004","name":"Source","hi":5}','00000000-0000-4000-a000-000000001004'),
 ('comps','verified-source-comp','{"id":"verified-source-comp","societyId":"verified-group","entries":["verified-source"]}','00000000-0000-4000-a000-000000001001'),
 ('cards','verified-source-card','{"id":"verified-source-card","societyId":"verified-group","compId":"verified-source-comp","playerId":"verified-source","gross":[3,4,5],"handicapIndexUsed":5}','00000000-0000-4000-a000-000000001004');
insert into public.ggc_group_memberships(group_id,player_id,role) values('verified-group','verified-source','member');
set local role authenticated;
do $t$ begin
 begin perform public.ggc_merge_verified_accounts('00000000-0000-4000-a000-000000001004','00000000-0000-4000-a000-000000001003','plain-fixture@example.invalid');raise exception 'TEST_FAILED: browser could merge arbitrary accounts';
 exception when insufficient_privilege then null; end;
end $t$;
reset role;
set local role service_role;
select public.ggc_merge_verified_accounts('00000000-0000-4000-a000-000000001004','00000000-0000-4000-a000-000000001003','plain-fixture@example.invalid');
reset role;
do $t$ begin
 if not exists(select 1 from public.ggc_records where kind='cards' and record_id='verified-source-card' and data->>'playerId'='plain-placeholder' and data->'gross'='[3,4,5]'::jsonb) then raise exception 'Merged account lost a card'; end if;
 if not exists(select 1 from private.ggc_retired_accounts where source_uid='00000000-0000-4000-a000-000000001004') then raise exception 'Old account not retired'; end if;
end $t$;

-- The surviving login can still edit a course owned by its retired account.
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-a000-000000001003',true);
do $t$ declare c record;begin
 select * into c from public.ggc_records where kind='courses' and record_id='verified-owned-course';
 perform public.ggc_save_record('courses',c.record_id,c.data||'{"name":"Retained ownership"}'::jsonb,c.version,false);
end $t$;
reset role;
-- Verified change to a previously unused email auto-links an existing placeholder.
insert into auth.users(id,email,email_confirmed_at,created_at,updated_at) values
 ('00000000-0000-4000-a000-000000001005','before-change@example.invalid',null,now(),now()),
 ('00000000-0000-4000-a000-000000001006','conflict-source@example.invalid',null,now(),now()),
 ('00000000-0000-4000-a000-000000001007','conflict-target@example.invalid',null,now(),now());
insert into public.ggc_records(kind,record_id,data,owner_id) values
 ('players','email-change-stable','{"id":"email-change-stable","authUserId":"00000000-0000-4000-a000-000000001005","name":"Stable","hi":10}','00000000-0000-4000-a000-000000001005'),
 ('players','email-change-placeholder','{"id":"email-change-placeholder","email":"after-change@example.invalid","name":"Placeholder","hi":10,"placeholder":true,"unclaimed":true}','00000000-0000-4000-a000-000000001001'),
 ('players','safeguarded-placeholder','{"id":"safeguarded-placeholder","email":"protected@example.invalid","name":"Protected","hi":10,"placeholder":true,"unclaimed":true}','00000000-0000-4000-a000-000000001001');
insert into public.ggc_group_memberships(group_id,player_id,role) values('verified-group','email-change-placeholder','member'),('verified-group','safeguarded-placeholder','member');
update auth.users set email_confirmed_at=now() where id in ('00000000-0000-4000-a000-000000001005','00000000-0000-4000-a000-000000001006','00000000-0000-4000-a000-000000001007');
update auth.users set email='after-change@example.invalid' where id='00000000-0000-4000-a000-000000001005';
do $t$ begin
 if not exists(select 1 from public.ggc_records where kind='players' and record_id='email-change-placeholder' and deleted and data->>'mergedInto'='email-change-stable') then raise exception 'Verified email change did not link placeholder'; end if;
 if not exists(select 1 from public.ggc_records where kind='players' and record_id='email-change-stable' and data->>'hi'='10' and data->>'email'='after-change@example.invalid') then raise exception 'Email change modified handicap or missed email'; end if;
end $t$;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-a000-000000001001',true);
create temp table protected_link as select public.ggc_prepare_golfer_signup_link('safeguarded-placeholder') response;
grant select on protected_link to authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-a000-000000001003',true);
do $t$ begin
 begin perform public.ggc_finish_verified_identity((select response->>'token' from protected_link));raise exception 'TEST_FAILED: wrong email claimed safeguarded golfer';
 exception when others then if sqlerrm<>'GGC_INVITATION_EMAIL_MISMATCH' then raise; end if;end;
end $t$;
-- Old source tokens cannot create another profile after being combined.
select set_config('request.jwt.claim.sub','00000000-0000-4000-a000-000000001004',true);
do $t$ begin
 begin perform public.ggc_save_record('players','00000000-0000-4000-a000-000000001004','{"id":"00000000-0000-4000-a000-000000001004","authUserId":"00000000-0000-4000-a000-000000001004","name":"Stale"}',null,false);raise exception 'TEST_FAILED: retired account wrote data';
 exception when others then if sqlerrm not in ('GGC_ACCOUNT_MERGED_SIGN_IN_REQUIRED','GGC_ACCESS_DENIED') then raise;end if;end;
end $t$;
reset role;
-- Conflicting submitted cards remain byte-for-byte intact and visible for review.
insert into public.ggc_records(kind,record_id,data,owner_id) values
 ('players','conflict-source','{"id":"conflict-source","authUserId":"00000000-0000-4000-a000-000000001006","name":"Source conflict","hi":10}','00000000-0000-4000-a000-000000001006'),
 ('players','conflict-target','{"id":"conflict-target","authUserId":"00000000-0000-4000-a000-000000001007","name":"Target conflict","hi":10}','00000000-0000-4000-a000-000000001007'),
 ('comps','conflict-comp','{"id":"conflict-comp","societyId":"verified-group","name":"Conflicting cards","entries":["conflict-source","conflict-target"]}','00000000-0000-4000-a000-000000001001'),
 ('cards','conflict-source-card','{"id":"conflict-source-card","societyId":"verified-group","compId":"conflict-comp","playerId":"conflict-source","gross":[4,5,6],"submitted":true}','00000000-0000-4000-a000-000000001006'),
 ('cards','conflict-target-card','{"id":"conflict-target-card","societyId":"verified-group","compId":"conflict-comp","playerId":"conflict-target","gross":[4,4,4],"submitted":true}','00000000-0000-4000-a000-000000001007');
insert into public.ggc_group_memberships(group_id,player_id,role) values('verified-group','conflict-source','member'),('verified-group','conflict-target','member');
-- Simulate a second legacy golfer ID on the source login. Its non-conflicting
-- card must also remain untouched when another profile requires review.
insert into public.ggc_records(kind,record_id,data,owner_id) values
 ('players','aaa-nonconflicting-source','{"id":"aaa-nonconflicting-source","name":"Legacy source","hi":10,"placeholder":true}','00000000-0000-4000-a000-000000001006'),
 ('comps','aaa-nonconflicting-comp','{"id":"aaa-nonconflicting-comp","societyId":"verified-group","entries":["aaa-nonconflicting-source"]}','00000000-0000-4000-a000-000000001001'),
 ('cards','aaa-nonconflicting-card','{"id":"aaa-nonconflicting-card","societyId":"verified-group","compId":"aaa-nonconflicting-comp","playerId":"aaa-nonconflicting-source","gross":[3,4,4]}','00000000-0000-4000-a000-000000001006');
update public.ggc_records set data=data||'{"authUserId":"00000000-0000-4000-a000-000000001006","placeholder":false}'::jsonb where kind='players' and record_id='aaa-nonconflicting-source';
insert into public.ggc_group_memberships(group_id,player_id,role) values('verified-group','aaa-nonconflicting-source','member');
create temp table conflict_baseline as select md5(string_agg(record_id||':'||data::text,'|' order by record_id)) checksum from public.ggc_records where kind='cards' and record_id in ('conflict-source-card','conflict-target-card','aaa-nonconflicting-card');
set local role service_role;
do $t$ declare r jsonb;begin
 r:=public.ggc_merge_verified_accounts('00000000-0000-4000-a000-000000001006','00000000-0000-4000-a000-000000001007','conflict-target@example.invalid');
 if r->>'needsReview'<>'true' or r->>'complete'<>'false' then raise exception 'Conflicting cards were not held for review';end if;
end $t$;
reset role;
do $t$ begin
 if (select md5(string_agg(record_id||':'||data::text,'|' order by record_id)) from public.ggc_records where kind='cards' and record_id in ('conflict-source-card','conflict-target-card','aaa-nonconflicting-card')) is distinct from (select checksum from conflict_baseline) then raise exception 'Conflicting cards changed';end if;
 if exists(select 1 from private.ggc_retired_accounts where source_uid='00000000-0000-4000-a000-000000001006') then raise exception 'Account retired before card review';end if;
end $t$;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-a000-000000001006',true);
do $t$ begin
 if jsonb_array_length(public.ggc_identity_merge_reviews())=0 then raise exception 'Source user cannot see their review';end if;
end $t$;
reset role;

-- Subsequent combinations retain access through the whole account chain.
set local role service_role;
select public.ggc_merge_verified_accounts('00000000-0000-4000-a000-000000001003','00000000-0000-4000-a000-000000001002','claim-fixture@example.invalid');
reset role;
do $t$ begin
 if not exists(select 1 from private.ggc_retired_accounts where source_uid='00000000-0000-4000-a000-000000001004' and target_uid='00000000-0000-4000-a000-000000001002') then raise exception 'Chained account ownership was not retained';end if;
end $t$;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-a000-000000001002',true);
do $t$ declare c record;begin
 select * into c from public.ggc_records where kind='courses' and record_id='verified-owned-course';
 if c.record_id is null then raise exception 'Surviving login lost an earlier account course';end if;
 perform public.ggc_save_record('courses',c.record_id,c.data,c.version,false);
end $t$;
reset role;
select 'PASS: verified matching and email changes, optional email safeguards, single-use links, unchanged owners/handicaps/cards, atomic service-only account merges, stale-client protection, conflicting card review and chained ownership' as result;
rollback;
