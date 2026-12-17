begin;
-- Apply after fantasy_api_role.sql. Only the trusted server may provision the fixed fan role.
create function fantasy.provision_public_fan(p_user uuid,p_name text) returns boolean language plpgsql security definer set search_path=pg_catalog as $$
begin
 if p_user is null or p_name is null or char_length(trim(p_name)) not between 3 and 80 then raise exception 'INVALID_PROFILE'; end if;
 insert into fantasy.profiles(user_id,display_name,role) values(p_user,trim(p_name),'fan') on conflict(user_id) do nothing;
 return exists(select 1 from fantasy.profiles where user_id=p_user);
end;
$$;
revoke all on function fantasy.provision_public_fan(uuid,text) from public,anon,authenticated;
grant execute on function fantasy.provision_public_fan(uuid,text) to fantasy_api;
commit;
