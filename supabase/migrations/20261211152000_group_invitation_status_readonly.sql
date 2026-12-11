-- Read-only, admin/owner-scoped invitation statuses for the Group member screen.
-- Never confuse Group invitation acceptance with GGC account signup.
create or replace function public.ggc_group_member_invitation_statuses(p_group_id text)
returns table(invited_player_id text,status text,created_at timestamptz,responded_at timestamptz)
language plpgsql stable security definer set search_path=''
as $function$
declare v_actor text;
begin
  if auth.uid() is null then raise exception 'GGC_SIGN_IN_REQUIRED'; end if;
  v_actor := public.ggc_group_my_player_id();
  if v_actor is null or not exists (
     select 1 from public.ggc_group_memberships m
     where m.group_id=p_group_id and m.player_id=v_actor
       and m.role in ('owner','admin')
  ) then
    raise exception 'GGC_GROUP_INVITATION_STATUS_FORBIDDEN';
  end if;
  return query
    select i.invited_player_id, i.status, i.created_at, i.responded_at
    from public.ggc_group_invitations_v2 i
    where i.group_id=p_group_id
      and exists (
        select 1 from public.ggc_group_memberships m
        where m.group_id=i.group_id and m.player_id=i.invited_player_id
      );
end;
$function$;
revoke all on function public.ggc_group_member_invitation_statuses(text) from public;
revoke all on function public.ggc_group_member_invitation_statuses(text) from anon;
grant execute on function public.ggc_group_member_invitation_statuses(text) to authenticated;
