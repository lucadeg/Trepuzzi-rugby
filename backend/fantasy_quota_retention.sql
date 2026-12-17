begin;
create index command_quota_bucket_idx on fantasy_private.command_quota(bucket);
create function fantasy_private.prune_command_quota(p_limit integer default 1000)
returns integer language plpgsql security definer set search_path='' as $$
declare v_count integer;
begin
 if p_limit is null or p_limit<1 or p_limit>10000 then raise exception 'INVALID_INPUT';end if;
 with expired as (
 select user_id,bucket from fantasy_private.command_quota
 where bucket<floor(extract(epoch from clock_timestamp())/60)-1440
 order by bucket,user_id limit p_limit for update skip locked
 )
 delete from fantasy_private.command_quota q using expired e
 where q.user_id=e.user_id and q.bucket=e.bucket;
 get diagnostics v_count=row_count;
 return v_count;
end;$$;
revoke all on function fantasy_private.prune_command_quota(integer) from public,anon,authenticated;
grant execute on function fantasy_private.prune_command_quota(integer) to service_role;
commit;
