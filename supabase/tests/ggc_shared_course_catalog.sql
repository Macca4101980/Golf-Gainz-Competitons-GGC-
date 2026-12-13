begin;
do $$
declare card jsonb;
begin
 card:=jsonb_build_object('name','Catalog fixture','holeCount',9,'entryStatus','complete','tees',jsonb_build_array(jsonb_build_object('name','Yellow','rating',35,'slope',120,'holes',(select jsonb_agg(jsonb_build_object('n',n,'par',4,'si',n)) from generate_series(1,9) n))));
 if not private.ggc_course_catalog_ready(card) then raise exception 'Complete native nine rejected'; end if;
 if private.ggc_course_catalog_ready(jsonb_set(card,'{entryStatus}','"draft"')) then raise exception 'Draft shared'; end if;
 if private.ggc_course_catalog_ready(jsonb_set(card,'{ocrReviewRequired}','true')) then raise exception 'Unreviewed scan shared'; end if;
 if private.ggc_course_catalog_ready(jsonb_set(card,'{tees,0,holes,1,si}','1')) then raise exception 'Duplicate SI shared'; end if;
 if private.ggc_course_catalog_ready(jsonb_set(card,'{tees,0,slope}','"bad"')) then raise exception 'Malformed card shared'; end if;
 if private.ggc_course_catalog_ready('{}') then raise exception 'Empty card shared'; end if;
end $$;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000731',true);
do $$
begin
 if not exists(select 1 from public.ggc_records where kind='courses' and not deleted) then raise exception 'Completed catalog not visible to unrelated signed-in reader'; end if;
 if exists(select 1 from public.ggc_records where kind='courses' and not deleted and data->>'entryStatus'='draft') then raise exception 'Unrelated reader sees draft'; end if;
 if exists(select 1 from public.ggc_records where kind='courses' and private.ggc_can_write_record(kind,data,owner_id)) then raise exception 'Catalog reader gained write permission'; end if;
end $$;
rollback;
