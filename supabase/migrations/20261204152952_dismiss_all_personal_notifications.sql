-- Dismiss for the current golfer only; never delete another member's updates.
create or replace function public.ggc_dismiss_all_group_updates()
returns uuid[] language plpgsql security definer set search_path=''
as $$
declare actor text; cutoff timestamptz:=statement_timestamp(); ids uuid[];
begin
 actor:=private.ggc_current_player_id();
 if auth.uid() is null or actor is null then raise exception 'GGC_GROUP_MEMBER_REQUIRED'; end if;
 select coalesce(array_agg(u.id),'{}'::uuid[]) into ids from public.ggc_group_updates u
 where u.deleted_at is null and u.created_at<=cutoff and (
  (u.audience='member' and u.target_player_id=actor)
  or (u.audience='admins' and private.ggc_updates_group_admin(u.group_id))
  or (u.audience='group' and private.ggc_updates_group_member(u.group_id))
 );
 insert into public.ggc_group_update_reads(update_id,player_id,read_at,dismissed_at)
 select id,actor,cutoff,cutoff from unnest(ids) id
 on conflict(update_id,player_id) do update set read_at=excluded.read_at,dismissed_at=excluded.dismissed_at;
 update public.ggc_push_deliveries d set status='failed',error_text='Dismissed by recipient'
 from public.ggc_push_subscriptions s
 where d.subscription_id=s.id and s.player_id=actor and d.update_id=any(ids) and d.status='pending';
 return ids;
end $$;
revoke all on function public.ggc_dismiss_all_group_updates() from public,anon,authenticated;
grant execute on function public.ggc_dismiss_all_group_updates() to authenticated;
