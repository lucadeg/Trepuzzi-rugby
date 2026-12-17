begin;
create function fantasy_private.prune_command_quota_locked(p_limit integer)
returns integer language plpgsql security definer set search_path='' as $$
begin
 if p_limit is null or p_limit<1 or p_limit>10000 then raise exception 'INVALID_INPUT';end if;
 if not pg_catalog.pg_try_advisory_xact_lock(183726410,1) then return -1;end if;
 return fantasy_private.prune_command_quota(p_limit);
end;$$;
revoke all on function fantasy_private.prune_command_quota_locked(integer) from public,anon,authenticated;
grant execute on function fantasy_private.prune_command_quota_locked(integer) to service_role;
revoke execute on function fantasy_private.prune_command_quota(integer) from service_role;
commit;
