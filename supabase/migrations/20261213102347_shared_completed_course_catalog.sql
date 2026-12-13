-- Course cards are community reference data. This adds read access only;
-- existing owner-only writes and all scoring/group policies are preserved.
create or replace function private.ggc_course_catalog_ready(p_data jsonb)
returns boolean language plpgsql immutable security invoker set search_path=''
as $$
declare t jsonb; h jsonb; n integer; si integer; par numeric; rating numeric; slope numeric; hole_n integer; sis integer[]; nums integer[];
begin
 if nullif(btrim(p_data->>'name'),'') is null or p_data->>'entryStatus'='draft' or coalesce((p_data->>'ocrReviewRequired')::boolean,false) then return false; end if;
 if jsonb_typeof(p_data->'tees')<>'array' or jsonb_array_length(p_data->'tees')=0 then return false; end if;
 n:=case when p_data->>'holeCount'='9' or (not(p_data?'holeCount') and jsonb_array_length(p_data->'tees'->0->'holes')=9) then 9 else 18 end;
 for t in select value from jsonb_array_elements(p_data->'tees') loop
  rating:=(t->>'rating')::numeric; slope:=(t->>'slope')::numeric;
  if nullif(btrim(t->>'name'),'') is null or rating is null or rating<=0 or rating>=100 or slope is null or slope<55 or slope>155 or slope<>trunc(slope) then return false; end if;
  if jsonb_typeof(t->'holes')<>'array' or jsonb_array_length(t->'holes')<>n then return false; end if;
  sis:='{}'; nums:='{}';
  for h in select value from jsonb_array_elements(t->'holes') loop
   if (h->>'n')::numeric<>trunc((h->>'n')::numeric) or (h->>'si')::numeric<>trunc((h->>'si')::numeric) then return false; end if;
   hole_n:=(h->>'n')::integer; si:=(h->>'si')::integer; par:=(h->>'par')::numeric;
   if hole_n is null or hole_n<1 or hole_n>n or hole_n=any(nums) or si is null or si<1 or si>n or si=any(sis) or par is null or par<3 or par>6 or par<>trunc(par) then return false; end if;
   sis:=array_append(sis,si); nums:=array_append(nums,hole_n);
  end loop;
 end loop;
 return true;
exception when others then return false;
end;
$$;
revoke all on function private.ggc_course_catalog_ready(jsonb) from public;
grant execute on function private.ggc_course_catalog_ready(jsonb) to authenticated;
create policy ggc_completed_course_catalog_read on public.ggc_records
for select to authenticated using (kind='courses' and not deleted and private.ggc_course_catalog_ready(data));
