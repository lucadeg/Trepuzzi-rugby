begin;
create function fantasy.join_league(p_user uuid,p_league uuid,p_name text,p_version bigint,p_key uuid,p_hash text)
returns jsonb language plpgsql security invoker set search_path=pg_catalog,fantasy as $$
declare l fantasy.leagues%rowtype; prior fantasy.transactions%rowtype; tid uuid; result jsonb;
begin
 if p_user is null or p_league is null or p_key is null or p_version is null or p_version<0 or p_hash is null or p_hash !~ '^[0-9a-f]{64}$' or p_name is null or char_length(trim(p_name)) not between 3 and 80 then raise exception 'invalid request'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_user::text||':'||p_key::text,0));
 select * into prior from fantasy.transactions where user_id=p_user and idempotency_key=p_key;
 if found then
 if prior.operation<>'league.join' or prior.request_hash<>p_hash then raise exception 'idempotency conflict'; end if;
 return prior.response;
 end if;
 select * into l from fantasy.leagues where id=p_league for update;
 if not found or l.version<>p_version then raise exception 'league unavailable or version conflict'; end if;
 if l.mode='private' and l.owner_id<>p_user then raise exception 'private league admission unavailable'; end if;
 if exists(select 1 from fantasy.rounds where league_id=l.id and locks_at<=clock_timestamp()) then raise exception 'registration closed'; end if;
 if (select count(*) from fantasy.teams where league_id=l.id)>=l.max_teams then raise exception 'league full'; end if;
 insert into fantasy.teams(league_id,owner_id,name,balance) values(l.id,p_user,trim(p_name),l.budget) returning id into tid;
 update fantasy.leagues set version=version+1 where id=l.id returning * into l;
 result:=jsonb_build_object('ok',true,'version',l.version,'teamId',tid);
 insert into fantasy.transactions(user_id,idempotency_key,operation,request_hash,status,version,response) values(p_user,p_key,'league.join',p_hash,'committed',l.version,result);
 insert into fantasy.audit_log(actor_id,operation,entity_id) values(p_user,'league.join',tid);
 return result;
end $$;
revoke all on function fantasy.join_league(uuid,uuid,text,bigint,uuid,text) from public,anon,authenticated;
commit;
