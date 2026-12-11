-- Keep legacy polling clients and the admin response list compatible with multi-answer polls.
create or replace function public.ggc_vote_group_poll(p_update_id uuid,p_option_id text)
returns void language plpgsql security definer set search_path='' as $fn$
begin
 perform public.ggc_vote_group_poll_choices(p_update_id,array[p_option_id]);
end;
$fn$;

create or replace function public.ggc_group_poll_responses(p_update_id uuid)
returns table(player_id text,player_name text,option_id text,voted_at timestamptz)
language plpgsql stable security definer set search_path='' as $fn$
declare item public.ggc_group_updates%rowtype; multiple boolean;
begin
 select * into item from public.ggc_group_updates where id=p_update_id and deleted_at is null;
 if item.id is null or item.kind<>'poll' or not private.ggc_updates_group_admin(item.group_id) then
   raise exception 'GGC_GROUP_ADMIN_REQUIRED';
 end if;
 select coalesce(s.allow_multiple,false) into multiple from public.ggc_group_poll_settings s where s.update_id=p_update_id;
 multiple:=coalesce(multiple,false);
 return query
 select m.player_id,coalesce(p.data->>'name','Unknown member'),
   case when multiple then mv.option_ids else v.option_id end,
   case when multiple then mv.latest_vote else v.updated_at end
 from public.ggc_group_memberships m
 join public.ggc_records p on p.kind='players' and p.record_id=m.player_id and not p.deleted
 left join public.ggc_group_update_votes v on v.update_id=item.id and v.player_id=m.player_id
 left join lateral (
   select string_agg(x.option_id,',' order by x.option_id) option_ids,max(x.updated_at) latest_vote
   from public.ggc_group_poll_multi_votes x
   where x.update_id=item.id and x.player_id=m.player_id
 ) mv on true
 where m.group_id=item.group_id
 order by lower(coalesce(p.data->>'name','Unknown member'));
end;
$fn$;

-- Members muted from chat cannot circumvent that restriction by adding poll choices.
create or replace function public.ggc_group_poll_add_choice(p_update_id uuid,p_label text)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare actor text; item public.ggc_group_updates%rowtype; new_id text; clean text; new_option jsonb; until_time timestamptz;
begin
 actor:=private.ggc_current_player_id();
 select * into item from public.ggc_group_updates where id=p_update_id and deleted_at is null for update;
 if actor is null or item.id is null or not private.ggc_updates_group_member(item.group_id) then raise exception 'GGC_GROUP_MEMBER_REQUIRED'; end if;
 select m.muted_until into until_time from public.ggc_group_chat_moderation m where m.group_id=item.group_id and m.player_id=actor;
 if until_time>now() then raise exception 'GGC_CHAT_MEMBER_MUTED'; end if;
 if item.kind<>'poll' or (item.closes_at is not null and item.closes_at<=now()) then raise exception 'GGC_POLL_CLOSED'; end if;
 if not exists(select 1 from public.ggc_group_poll_settings where update_id=p_update_id and allow_add_options) then
  raise exception 'GGC_POLL_CHOICES_LOCKED'; end if;
 clean:=btrim(coalesce(p_label,''));
 if char_length(clean) not between 1 and 100 then raise exception 'GGC_POLL_INVALID_CHOICE'; end if;
 if jsonb_array_length(item.options)>=10 then raise exception 'GGC_POLL_CHOICE_LIMIT'; end if;
 if exists(select 1 from jsonb_array_elements(item.options) o where lower(btrim(o->>'label'))=lower(clean)) then raise exception 'GGC_POLL_DUPLICATE_CHOICE'; end if;
 new_id:=gen_random_uuid()::text;
 new_option:=jsonb_build_object('id',new_id,'label',clean);
 update public.ggc_group_updates set options=options||jsonb_build_array(new_option),updated_at=now() where id=p_update_id;
 return new_option;
end;
$fn$;

revoke all on function public.ggc_vote_group_poll(uuid,text),public.ggc_group_poll_responses(uuid),public.ggc_group_poll_add_choice(uuid,text) from public,anon;
grant execute on function public.ggc_vote_group_poll(uuid,text),public.ggc_group_poll_responses(uuid),public.ggc_group_poll_add_choice(uuid,text) to authenticated;
