-- Creation gate only: existing scorecards, group administration and results remain governed by existing RLS.
create function private.ggc_membership_creation_guard() returns trigger
language plpgsql security invoker set search_path='' as $$
declare required_tier integer; effective_tier integer; actor uuid:=auth.uid(); enabled boolean;
begin
 if new.kind not in ('societies','comps','leagues') or new.deleted then return new; end if;
 if tg_op='UPDATE' then
   if not old.deleted then
     -- Prevent turning a standalone event into a new linked event to bypass the creation gate.
     if new.kind<>'comps' or not (coalesce((new.data->>'format'='eclectic' and new.data->>'format' is distinct from old.data->>'format'),false) or exists (
       select 1 from unnest(array['leagueId','matchplaySeriesId','teamEventId','interClubSeriesId']) k
       where nullif(new.data->>k,'') is not null and new.data->>k is distinct from old.data->>k
     )) then return new; end if;
     required_tier:=3;
   end if;
 end if;
 if required_tier is null then
   required_tier:=case when new.kind='leagues' then 3 when new.kind='comps' and
   (exists(select 1 from unnest(array['leagueId','matchplaySeriesId','teamEventId','interClubSeriesId']) k where nullif(new.data->>k,'') is not null)
    or new.data->>'format'='eclectic') then 3 else 2 end;
 end if;
 -- Maintenance operations without a user session are not customer creation requests.
 if actor is null then return new; end if;
 select enforcement_enabled into enabled from public.ggc_membership_settings where singleton;
 if enabled is false then return new; end if;
 if exists(select 1 from public.ggc_platform_admins where user_id=actor) then return new; end if;
 select tier into effective_tier from public.ggc_memberships where user_id=actor and (valid_until>now() or (complimentary and valid_until is null));
 if coalesce(effective_tier,1)<required_tier then
   raise exception using errcode='42501',message=case when required_tier=3 then 'GGC_MEMBERSHIP_PRO_REQUIRED' else 'GGC_MEMBERSHIP_ORGANISER_REQUIRED' end;
 end if;
 return new;
end $$;
revoke all on function private.ggc_membership_creation_guard() from public,anon,authenticated;
create trigger ggc_membership_creation_guard before insert or update on public.ggc_records for each row execute function private.ggc_membership_creation_guard();
