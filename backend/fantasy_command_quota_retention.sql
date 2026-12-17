begin;
create or replace function fantasy_private.prune_command_quota_locked(p_limit integer)
returns integer language plpgsql security definer set search_path='' as $$
declare v_global integer; v_specific integer;
begin
 if p_limit is null or p_limit<1 or p_limit>10000 then raise exception 'INVALID_INPUT';end if;
 if not pg_catalog.pg_try_advisory_xact_lock(183726410,1) then return -1;end if;
 v_global:=fantasy_private.prune_command_quota(p_limit);
 if v_global=p_limit then return v_global;end if;
 with expired as (
 select user_id,command,bucket from fantasy_private.command_specific_quota
 where bucket<floor(extract(epoch from clock_timestamp())/60)-1440
 order by bucket,user_id,command limit (p_limit-v_global) for update skip locked
 )
 delete from fantasy_private.command_specific_quota q using expired e
 where q.user_id=e.user_id and q.command=e.command and q.bucket=e.bucket;
 get diagnostics v_specific=row_count;
 return v_global+v_specific;
end;$$;
revoke all on function fantasy_private.prune_command_quota_locked(integer) from public,anon,authenticated;
grant execute on function fantasy_private.prune_command_quota_locked(integer) to service_role;
commit;
