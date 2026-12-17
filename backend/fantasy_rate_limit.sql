begin;
create table fantasy_private.command_quota(
 user_id uuid not null references auth.users(id),
 bucket bigint not null,
 hits integer not null check(hits between 1 and 60),
 primary key(user_id,bucket)
);
alter table fantasy_private.command_quota enable row level security;
revoke all on fantasy_private.command_quota from public,anon,authenticated;
grant select,insert,update on fantasy_private.command_quota to service_role;
create function fantasy_private.consume_command_quota(p_user uuid)
returns boolean language plpgsql security invoker set search_path='' as $$
declare v_bucket bigint:=floor(extract(epoch from clock_timestamp())/60); v_hits integer;
begin
 if p_user is null then raise exception 'INVALID_INPUT';end if;
 insert into fantasy_private.command_quota as q(user_id,bucket,hits) values(p_user,v_bucket,1)
 on conflict(user_id,bucket) do update set hits=q.hits+1 where q.hits<60
 returning hits into v_hits;
 return v_hits is not null;
end;$$;
revoke all on function fantasy_private.consume_command_quota(uuid) from public,anon,authenticated;
grant execute on function fantasy_private.consume_command_quota(uuid) to service_role;
commit;
