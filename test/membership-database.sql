-- Run against isolated test only. All fixtures, switch changes and grants roll back.
begin;
select set_config('ggc.test_admin',(select user_id::text from public.ggc_platform_admins limit 1),true);
select set_config('ggc.test_user',(select id::text from auth.users where id not in(select user_id from public.ggc_platform_admins) limit 1),true);
select set_config('request.jwt.claims','{"role":"service_role"}',true);
set local role service_role;
do $$
declare a uuid:=current_setting('ggc.test_admin')::uuid; u uuid:=current_setting('ggc.test_user')::uuid; first_expiry timestamptz; second_expiry timestamptz; request_id uuid:=gen_random_uuid(); rejected boolean;
begin
 -- Existing test account is only changed inside this rolled-back transaction.
 delete from public.ggc_memberships where user_id=u;
 first_expiry:=public.ggc_extend_membership(u,2::smallint,'test:payment:one','2026-12-14 12:00:00+00','manual_payment');
 assert first_expiry='2027-12-14 12:00:00+00'::timestamptz,'First year wrong';
 second_expiry:=public.ggc_extend_membership(u,2::smallint,'test:payment:two','2026-12-15 12:00:00+00','manual_payment');
 assert second_expiry='2028-12-14 12:00:00+00'::timestamptz,'Early renewal lost remaining time';
 assert public.ggc_extend_membership(u,2::smallint,'test:payment:two','2026-12-15 12:00:00+00','manual_payment')=second_expiry,'Duplicate payment extended access twice';
 rejected:=false;begin perform public.ggc_extend_membership(u,3::smallint,'test:payment:two',now(),'manual_payment');exception when others then rejected:=true;end;assert rejected,'Mismatched replay accepted';
 rejected:=false;begin perform public.ggc_extend_membership(u,3::smallint,'test:wrong:upgrade',now(),'manual_payment');exception when others then rejected:=true;end;assert rejected,'Unsupported tier change charged';
 rejected:=false;begin perform public.ggc_admin_membership(u,u,3::smallint,null,true,'Unauthorized grant',gen_random_uuid());exception when insufficient_privilege then rejected:=true;end;assert rejected,'Ordinary member granted access';
 perform public.ggc_admin_membership(a,u,3::smallint,null,true,'Test complimentary grant',request_id);
 perform public.ggc_admin_membership(a,u,3::smallint,null,true,'Test complimentary grant',request_id);
 assert (select count(*) from public.ggc_membership_audit where id=request_id)=1,'Grant was duplicated';
 rejected:=false;begin perform public.ggc_admin_membership(a,u,2::smallint,now()+interval '1 year',false,'Shorten unlimited grant',gen_random_uuid());exception when others then rejected:=true;end;assert rejected,'Unlimited access could be shortened';
 assert not has_table_privilege('authenticated','public.ggc_memberships','UPDATE'),'Client may edit membership';
 assert not has_function_privilege('authenticated','public.ggc_admin_membership(uuid,uuid,smallint,timestamptz,boolean,text,uuid)','EXECUTE'),'Client may call privileged grant';
 assert not has_function_privilege('authenticated','public.ggc_fulfil_membership(uuid,smallint,text,timestamptz,text,integer,text,uuid)','EXECUTE'),'Client may fulfil payments';
end $$;
reset role;
-- Prove the creation gate leaves ordinary existing administration and cards alone.
delete from public.ggc_memberships where user_id=current_setting('ggc.test_user')::uuid;
update public.ggc_membership_settings set enforcement_enabled=true where singleton;
create temporary table membership_guard_test(kind text,deleted boolean default false,data jsonb);
grant select,insert,update on membership_guard_test to authenticated;
create trigger membership_guard before insert or update on membership_guard_test for each row execute function private.ggc_membership_creation_guard();
select set_config('request.jwt.claims',jsonb_build_object('role','authenticated','sub',current_setting('ggc.test_user'))::text,true);
set local role authenticated;
do $$ declare rejected boolean; begin
 rejected:=false;begin insert into membership_guard_test(kind,data) values('societies','{}');exception when insufficient_privilege then rejected:=true;end;assert rejected,'Free account created group';
 insert into membership_guard_test(kind,data) values('cards','{"gross":[4,5,6]}');
end $$;
reset role;
-- Seed existing competition without a customer session, then edit as Free.
select set_config('request.jwt.claims','{}',true);
insert into membership_guard_test(kind,data) values('comps','{"format":"stableford","name":"Existing competition"}');
select set_config('request.jwt.claims',jsonb_build_object('role','authenticated','sub',current_setting('ggc.test_user'))::text,true);
set local role authenticated;
do $$ declare rejected boolean; begin
 update membership_guard_test set data=jsonb_set(data,'{name}','"Edited by existing Free admin"') where kind='comps';
 rejected:=false;begin update membership_guard_test set data=jsonb_set(data,'{format}','"eclectic"') where kind='comps';exception when insufficient_privilege then rejected:=true;end;assert rejected,'Free account converted to multi-round eclectic';
end $$;
reset role;
rollback;
select 'Membership renewal, duplicate, grant, permission and existing-golf checks passed; all fixtures rolled back' as result;
