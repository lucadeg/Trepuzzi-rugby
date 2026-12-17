begin;
alter table fantasy_private.command_specific_quota drop constraint command_specific_quota_command_check;
alter table fantasy_private.command_specific_quota add constraint command_specific_quota_command_check check(command in ('purchase','submitLineup','activateCard','receipt'));
create or replace function fantasy_private.consume_command_quota(p_user uuid,p_command text)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_bucket bigint:=floor(extract(epoch from clock_timestamp())/60); v_limit integer; v_hits integer;
begin
 v_limit:=case p_command when 'purchase' then 20 when 'submitLineup' then 10 when 'activateCard' then 30 when 'receipt' then 20 else null end;
 if p_user is null or v_limit is null then raise exception 'INVALID_INPUT';end if;
 insert into fantasy_private.command_quota as q(user_id,bucket,hits) values(p_user,v_bucket,1)
 on conflict(user_id,bucket) do update set hits=q.hits+1 where q.hits<60 returning hits into v_hits;
 if v_hits is null then return false;end if;
 insert into fantasy_private.command_specific_quota as q(user_id,command,bucket,hits) values(p_user,p_command,v_bucket,1)
 on conflict(user_id,command,bucket) do update set hits=q.hits+1 where q.hits<v_limit returning hits into v_hits;
 return v_hits is not null;
end;$$;
commit;
