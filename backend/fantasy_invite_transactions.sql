begin;
-- Apply after fantasy_api_role.sql. Existing join procedure remains authoritative.
create function fantasy.invite_mutate(p_user uuid,p_league uuid,p_invitee uuid,p_action text,p_days integer,p_version bigint,p_key uuid,p_hash text)
returns jsonb language plpgsql security invoker set search_path=pg_catalog,fantasy as $$
declare l fantasy.leagues%rowtype; prior fantasy.transactions%rowtype; result jsonb;
begin
 if p_user is null or p_league is null or p_invitee is null or p_user=p_invitee or p_key is null or p_version is null or p_version<0 or p_hash is null or p_hash !~ '^[0-9a-f]{64}$' or p_action is null or p_action not in ('issue','revoke') or (p_action='issue' and (p_days is null or p_days not between 1 and 30)) or (p_action='revoke' and p_days is not null) then raise exception 'invalid request'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_user::text||':'||p_key::text,0));
 select * into prior from fantasy.transactions where user_id=p_user and idempotency_key=p_key;
 if found then
 if prior.operation<>'invite.'||p_action or prior.request_hash<>p_hash then raise exception 'idempotency conflict'; end if;
 return prior.response;
 end if;
 select * into l from fantasy.leagues where id=p_league and owner_id=p_user and mode='private' for update;
 if not found or l.version<>p_version then raise exception 'league unavailable or version conflict'; end if;
 if p_action='issue' then
 if exists(select 1 from fantasy.blocks where (actor_id=p_user and target_id=p_invitee) or (actor_id=p_invitee and target_id=p_user)) then raise exception 'profile unavailable'; end if;
 if exists(select 1 from fantasy.rounds where league_id=l.id and locks_at<=clock_timestamp()) then raise exception 'registration closed'; end if;
 if (select count(*) from fantasy.teams where league_id=l.id)>=l.max_teams then raise exception 'league full'; end if;
 end if;
 perform fantasy.manage_invite(p_user,p_league,p_invitee,p_action,case when p_action='issue' then clock_timestamp()+p_days*interval '1 day' else null end);
 update fantasy.leagues set version=version+1 where id=l.id returning * into l;
 result:=jsonb_build_object('ok',true,'version',l.version,'leagueId',l.id,'inviteeId',p_invitee);
 insert into fantasy.transactions(user_id,idempotency_key,operation,request_hash,status,version,response) values(p_user,p_key,'invite.'||p_action,p_hash,'committed',l.version,result);
 return result;
end $$;
revoke all on function fantasy.invite_mutate(uuid,uuid,uuid,text,integer,bigint,uuid,text) from public,anon,authenticated;
grant insert on fantasy.league_invites to fantasy_api;
grant update(expires_at,issued_by,revoked_at) on fantasy.league_invites to fantasy_api;
grant execute on function fantasy.manage_invite(uuid,uuid,uuid,text,timestamptz),fantasy.invite_mutate(uuid,uuid,uuid,text,integer,bigint,uuid,text) to fantasy_api;
commit;
