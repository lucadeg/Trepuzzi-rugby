begin;
create function fantasy.initialize_h2h_rounds(p_user uuid,p_league uuid,p_dates timestamptz[],p_version bigint,p_key uuid,p_hash text) returns jsonb
language plpgsql security definer set search_path=pg_catalog,fantasy as $$
declare l fantasy.leagues%rowtype; prior fantasy.transactions%rowtype; n integer; i integer; receipt jsonb;
begin
 if p_user is null or p_league is null or p_key is null or p_version is null or p_version<0 or p_hash is null or p_hash !~ '^[0-9a-f]{64}$' or p_dates is null or array_ndims(p_dates) is distinct from 1 or array_lower(p_dates,1)<>1 then raise exception 'invalid request'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_user::text||':'||p_key::text,0));
 select * into prior from fantasy.transactions where user_id=p_user and idempotency_key=p_key;
 if found then
 if prior.operation<>'h2h.rounds' or prior.request_hash<>p_hash then raise exception 'idempotency conflict'; end if;
 return prior.response;
 end if;
 select * into l from fantasy.leagues where id=p_league and owner_id=p_user and mode='head-to-head' for update;
 if not found or l.version<>p_version then raise exception 'league unavailable or version conflict'; end if;
 if exists(select 1 from fantasy.rounds where league_id=p_league) or exists(select 1 from fantasy.h2h_schedules where league_id=p_league) then raise exception 'rounds already initialized'; end if;
 select count(*) into n from fantasy.teams where league_id=p_league;
 if n<2 or n>64 then raise exception 'invalid team count'; end if;
 if n%2=0 then n:=n-1; end if;
 if cardinality(p_dates)<>n then raise exception 'invalid round count'; end if;
 for i in 1..n loop
 if p_dates[i] is null or not isfinite(p_dates[i]) or p_dates[i]<=clock_timestamp() or (i>1 and p_dates[i]<=p_dates[i-1]) then raise exception 'invalid round chronology'; end if;
 insert into fantasy.rounds(league_id,number,locks_at) values(p_league,i,p_dates[i]);
 end loop;
 update fantasy.leagues set version=version+1 where id=p_league returning * into l;
 receipt:=jsonb_build_object('ok',true,'version',l.version,'leagueId',p_league,'roundCount',n);
 insert into fantasy.transactions(user_id,idempotency_key,operation,request_hash,status,version,response) values(p_user,p_key,'h2h.rounds',p_hash,'committed',l.version,receipt);
 insert into fantasy.audit_log(actor_id,operation,entity_id) values(p_user,'h2h.rounds',p_league);
 return receipt;
end $$;
revoke all on function fantasy.initialize_h2h_rounds(uuid,uuid,timestamptz[],bigint,uuid,text) from public,anon,authenticated;
grant execute on function fantasy.initialize_h2h_rounds(uuid,uuid,timestamptz[],bigint,uuid,text) to fantasy_api;
commit;
