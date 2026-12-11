-- Owner moderation also applies to admin announcements created from the old Updates tab.
-- Otherwise a muted admin could bypass the new Group chat mute.
create or replace function public.ggc_create_group_update(p_group_id text,p_kind text,p_title text,p_body text default '',p_options jsonb default '[]'::jsonb,p_closes_at timestamptz default null)
returns uuid language plpgsql security definer set search_path='' as $fn$
declare actor text; new_id uuid; clean_options jsonb; until_time timestamptz;
begin
 actor:=private.ggc_current_player_id();
 if actor is null or not private.ggc_updates_group_admin(p_group_id) then raise exception 'GGC_GROUP_ADMIN_REQUIRED'; end if;
 select m.muted_until into until_time from public.ggc_group_chat_moderation m
 where m.group_id=p_group_id and m.player_id=actor;
 if until_time>now() then raise exception 'GGC_CHAT_MEMBER_MUTED'; end if;
 if p_kind not in ('announcement','poll') then raise exception 'GGC_INVALID_UPDATE_KIND'; end if;
 clean_options:=case when p_kind='poll' then coalesce(p_options,'[]'::jsonb) else '[]'::jsonb end;
 if p_kind='poll' and (jsonb_typeof(clean_options)<>'array' or jsonb_array_length(clean_options) not between 2 and 10 or exists(select 1 from jsonb_array_elements(clean_options) o where coalesce(o->>'id','')='' or char_length(btrim(coalesce(o->>'label',''))) not between 1 and 100)) then raise exception 'GGC_INVALID_POLL_OPTIONS'; end if;
 insert into public.ggc_group_updates(group_id,kind,title,body,options,closes_at,created_by_player_id)
 values(p_group_id,p_kind,btrim(p_title),btrim(coalesce(p_body,'')),clean_options,case when p_kind='poll' then p_closes_at end,actor)
 returning id into new_id;
 insert into public.ggc_group_update_reads(update_id,player_id) values(new_id,actor);
 return new_id;
end;
$fn$;
revoke all on function public.ggc_create_group_update(text,text,text,text,jsonb,timestamptz) from public,anon;
grant execute on function public.ggc_create_group_update(text,text,text,text,jsonb,timestamptz) to authenticated;
