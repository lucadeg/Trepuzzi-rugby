begin;
create function fantasy.market_mutate(p_user uuid,p_team uuid,p_player uuid,p_operation text,p_version bigint,p_key uuid,p_hash text)
returns jsonb language plpgsql security invoker set search_path=pg_catalog,fantasy as $$
declare t fantasy.teams%rowtype; l fantasy.leagues%rowtype; p fantasy.players%rowtype; prior fantasy.transactions%rowtype; cost bigint; result jsonb;
begin
 if p_user is null or p_team is null or p_player is null or p_key is null or p_version is null or p_version<0 or p_operation is null or p_operation not in ('buy','sell') or p_hash is null or p_hash !~ '^[0-9a-f]{64}$' then raise exception 'invalid request'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_user::text||':'||p_key::text,0));
 select * into prior from fantasy.transactions where user_id=p_user and idempotency_key=p_key;
 if found then
  if prior.operation<>p_operation or prior.request_hash<>p_hash then raise exception 'idempotency conflict'; end if;
  return prior.response;
 end if;
 select * into t from fantasy.teams where id=p_team and owner_id=p_user for update;
 if not found then raise exception 'team unavailable'; end if;
 if t.version<>p_version then raise exception 'version conflict'; end if;
 select * into strict l from fantasy.leagues where id=t.league_id for share;
 if t.balance+(select coalesce(sum(purchase_price),0) from fantasy.roster where team_id=t.id)<>l.budget then raise exception 'ledger mismatch'; end if;
 if p_operation='buy' then
  select * into p from fantasy.players where id=p_player and active for share;
  if not found then raise exception 'player unavailable'; end if;
  if not exists(select 1 from fantasy.league_championships where league_id=l.id and championship_id=p.championship_id) then raise exception 'championship unavailable'; end if;
  if (select count(*) from fantasy.roster where team_id=t.id)>=l.max_roster then raise exception 'roster full'; end if;
  if p.price>t.balance then raise exception 'insufficient budget'; end if;
  insert into fantasy.roster(team_id,player_id,purchase_price) values(t.id,p.id,p.price);
  cost := -p.price;
 else
  if exists(select 1 from fantasy.lineups x join fantasy.lineup_members m on m.lineup_id=x.id where x.team_id=t.id and m.player_id=p_player) then raise exception 'player assigned to lineup'; end if;
  delete from fantasy.roster where team_id=t.id and player_id=p_player returning purchase_price into cost;
  if not found then raise exception 'player not owned'; end if;
 end if;
 update fantasy.teams set balance=balance+cost,version=version+1 where id=t.id returning * into t;
 result:=jsonb_build_object('ok',true,'version',t.version,'balance',t.balance);
 insert into fantasy.transactions(user_id,idempotency_key,operation,request_hash,status,version,response) values(p_user,p_key,p_operation,p_hash,'committed',t.version,result);
 insert into fantasy.audit_log(actor_id,operation,entity_id) values(p_user,'market.'||p_operation,t.id);
 return result;
end $$;
revoke all on function fantasy.market_mutate(uuid,uuid,uuid,text,bigint,uuid,text) from public,anon,authenticated;
commit;
