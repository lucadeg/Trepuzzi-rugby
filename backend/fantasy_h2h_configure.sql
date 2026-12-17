begin;
-- Owner-bound wrapper; the raw generator remains unavailable to fantasy_api.
create function fantasy.configure_h2h(p_user uuid,p_league uuid,p_win integer,p_draw integer,p_loss integer,p_version bigint,p_key uuid,p_hash text) returns jsonb
language plpgsql security definer set search_path=pg_catalog,fantasy as $$
declare l fantasy.leagues%rowtype; prior fantasy.transactions%rowtype; receipt jsonb;
begin
 if p_user is null or p_league is null or p_key is null or p_hash is null or p_hash !~ '^[0-9a-f]{64}$' or p_version is null or p_version<0 or p_win is null or p_draw is null or p_loss is null or p_win>100 or p_win<=p_draw or p_draw<p_loss or p_loss<0 then raise exception 'invalid request'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_user::text||':'||p_key::text,0));
 select * into prior from fantasy.transactions where user_id=p_user and idempotency_key=p_key;
 if found then
 if prior.operation<>'h2h.configure' or prior.request_hash<>p_hash then raise exception 'idempotency conflict'; end if;
 return prior.response;
 end if;
 select * into l from fantasy.leagues where id=p_league and owner_id=p_user and mode='head-to-head' for update;
 if not found or l.version<>p_version then raise exception 'league unavailable or version conflict'; end if;
 if exists(select 1 from fantasy.h2h_schedules where league_id=p_league) then raise exception 'calendar already frozen'; end if;
 receipt:=fantasy.generate_h2h(p_league,p_win,p_draw,p_loss);
 select * into l from fantasy.leagues where id=p_league;
 receipt:=receipt||jsonb_build_object('ok',true,'version',l.version);
 insert into fantasy.transactions(user_id,idempotency_key,operation,request_hash,status,version,response) values(p_user,p_key,'h2h.configure',p_hash,'committed',l.version,receipt);
 insert into fantasy.audit_log(actor_id,operation,entity_id) values(p_user,'h2h.configure',p_league);
 return receipt;
end $$;
revoke all on function fantasy.configure_h2h(uuid,uuid,integer,integer,integer,bigint,uuid,text) from public,anon,authenticated;
grant execute on function fantasy.configure_h2h(uuid,uuid,integer,integer,integer,bigint,uuid,text) to fantasy_api;
commit;
