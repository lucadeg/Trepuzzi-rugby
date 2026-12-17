begin;
create table fantasy_private.command_specific_quota(
 user_id uuid not null references auth.users(id),
 command text not null check(command in ('purchase','submitLineup','activateCard')),
 bucket bigint not null,
 hits integer not null check(hits between 1 and 60),
 primary key(user_id,command,bucket)
);
alter table fantasy_private.command_specific_quota enable row level security;
revoke all on fantasy_private.command_specific_quota from public,anon,authenticated,service_role;
create index command_specific_quota_bucket_idx on fantasy_private.command_specific_quota(bucket);
create function fantasy_private.consume_command_quota(p_user uuid,p_command text)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_bucket bigint:=floor(extract(epoch from clock_timestamp())/60); v_limit integer; v_hits integer;
begin
 v_limit:=case p_command when 'purchase' then 20 when 'submitLineup' then 10 when 'activateCard' then 30 else null end;
 if p_user is null or v_limit is null then raise exception 'INVALID_INPUT';end if;
 insert into fantasy_private.command_quota as q(user_id,bucket,hits) values(p_user,v_bucket,1)
 on conflict(user_id,bucket) do update set hits=q.hits+1 where q.hits<60 returning hits into v_hits;
 if v_hits is null then return false;end if;
 insert into fantasy_private.command_specific_quota as q(user_id,command,bucket,hits) values(p_user,p_command,v_bucket,1)
 on conflict(user_id,command,bucket) do update set hits=q.hits+1 where q.hits<v_limit returning hits into v_hits;
 return v_hits is not null;
end;$$;
revoke all on function fantasy_private.consume_command_quota(uuid,text) from public,anon,authenticated;
grant execute on function fantasy_private.consume_command_quota(uuid,text) to service_role;
revoke execute on function fantasy_private.consume_command_quota(uuid) from service_role;
revoke insert,update on fantasy_private.command_quota from service_role;
commit;
