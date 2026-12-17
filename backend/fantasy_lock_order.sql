begin;
-- Acquire league before team, matching draft mutations.
create or replace function fantasy.save_lineup(p_user uuid,p_team uuid,p_round uuid,p_starters uuid[],p_reserves uuid[],p_captain uuid,p_version bigint,p_key uuid,p_hash text)
returns jsonb language plpgsql security invoker set search_path=pg_catalog,fantasy as $$
declare t fantasy.teams%rowtype; l fantasy.leagues%rowtype; r fantasy.rounds%rowtype; prior fantasy.transactions%rowtype; lid uuid; members uuid[]; result jsonb;
begin
 if p_user is null or p_team is null or p_round is null or p_key is null or p_version is null or p_version<0 or p_hash is null or p_hash !~ '^[0-9a-f]{64}$' or p_starters is null or p_reserves is null or p_captain is null then raise exception 'invalid request'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_user::text||':'||p_key::text,0));
 select * into prior from fantasy.transactions where user_id=p_user and idempotency_key=p_key;
 if found then
 if prior.operation<>'lineup.save' or prior.request_hash<>p_hash then raise exception 'idempotency conflict'; end if;
 return prior.response;
 end if;
 select l0.* into l from fantasy.leagues l0 join fantasy.teams t0 on t0.league_id=l0.id where t0.id=p_team and t0.owner_id=p_user for share of l0;
 if not found then raise exception 'team unavailable'; end if;
 select * into t from fantasy.teams where id=p_team and owner_id=p_user and league_id=l.id for update;
 if not found then raise exception 'team unavailable'; end if;
 if t.version<>p_version then raise exception 'version conflict'; end if;
 select * into r from fantasy.rounds where id=p_round and league_id=t.league_id for share;
 if not found or r.locks_at<=clock_timestamp() then raise exception 'round unavailable or locked'; end if;
 members:=p_starters||p_reserves;
 if cardinality(p_starters)<>l.lineup_size or cardinality(members)>l.max_roster or array_position(members,null) is not null or not (p_captain=any(p_starters)) then raise exception 'invalid lineup'; end if;
 if (select count(distinct x) from unnest(members) as u(x))<>cardinality(members) then raise exception 'duplicate player'; end if;
 if (select count(*) from fantasy.roster where team_id=t.id and player_id=any(members))<>cardinality(members) then raise exception 'player outside roster'; end if;
 insert into fantasy.lineups(team_id,round_id) values(t.id,r.id) on conflict(team_id,round_id) do update set version=fantasy.lineups.version+1 returning id into lid;
 delete from fantasy.lineup_members where lineup_id=lid;
 insert into fantasy.lineup_members(lineup_id,player_id,starter,captain) select lid,x,x=any(p_starters),x=p_captain from unnest(members) as u(x);
 update fantasy.teams set version=version+1 where id=t.id returning * into t;
 result:=jsonb_build_object('ok',true,'version',t.version,'lineupId',lid);
 insert into fantasy.transactions(user_id,idempotency_key,operation,request_hash,status,version,response) values(p_user,p_key,'lineup.save',p_hash,'committed',t.version,result);
 insert into fantasy.audit_log(actor_id,operation,entity_id) values(p_user,'lineup.save',lid);
 return result;
end $$;
create or replace function fantasy.market_mutate(p_user uuid,p_team uuid,p_player uuid,p_operation text,p_version bigint,p_key uuid,p_hash text)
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
 select l0.* into l from fantasy.leagues l0 join fantasy.teams t0 on t0.league_id=l0.id where t0.id=p_team and t0.owner_id=p_user for share of l0;
 if not found then raise exception 'team unavailable'; end if;
 select * into t from fantasy.teams where id=p_team and owner_id=p_user and league_id=l.id for update;
 if not found then raise exception 'team unavailable'; end if;
 if l.mode='draft' then raise exception 'draft market disabled'; end if;
 if t.version<>p_version then raise exception 'version conflict'; end if;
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
commit;
