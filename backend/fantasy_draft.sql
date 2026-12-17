begin;
create table fantasy.draft_config(
 league_id uuid primary key references fantasy.leagues(id),
 rounds integer not null check(rounds between 1 and 1000),
 turn_seconds integer not null check(turn_seconds between 15 and 3600),
 next_pick integer not null default 1 check(next_pick>0),
 deadline timestamptz not null,
 version bigint not null default 0
);
create table fantasy.draft_teams(
 league_id uuid references fantasy.draft_config(league_id),
 team_id uuid not null,
 seed integer not null check(seed between 1 and 64),
 primary key(league_id,team_id),unique(league_id,seed),
 foreign key(team_id,league_id) references fantasy.teams(id,league_id)
);
create table fantasy.draft_pool(
 league_id uuid references fantasy.draft_config(league_id),
 player_id uuid references fantasy.players(id),
 price bigint not null check(price between 0 and 9007199254740991),
 primary key(league_id,player_id)
);
create table fantasy.draft_picks(
 league_id uuid not null,
 pick_number integer not null check(pick_number>0),
 team_id uuid not null,player_id uuid not null,
 price bigint not null check(price>=0),
 picked_at timestamptz not null default clock_timestamp(),
 primary key(league_id,pick_number),unique(league_id,player_id),
 foreign key(league_id,team_id) references fantasy.draft_teams(league_id,team_id),
 foreign key(league_id,player_id) references fantasy.draft_pool(league_id,player_id)
);
do $$ declare t text;begin
 foreach t in array array['draft_config','draft_teams','draft_pool','draft_picks'] loop
 execute format('alter table fantasy.%I enable row level security',t);
 execute format('revoke all on fantasy.%I from public,anon,authenticated',t);
 execute format('create policy draft_read on fantasy.%I for select to fantasy_api using(true)',t);
 execute format('grant select on fantasy.%I to fantasy_api',t);
 end loop;
end $$;
create function fantasy.configure_draft(p_user uuid,p_league uuid,p_teams uuid[],p_rounds integer,p_seconds integer,p_version bigint,p_key uuid,p_hash text) returns jsonb
language plpgsql security definer set search_path=pg_catalog,fantasy as $$
declare l fantasy.leagues%rowtype; prior fantasy.transactions%rowtype;n integer;i integer;receipt jsonb;
begin
 if p_user is null or p_league is null or p_key is null or p_hash is null or p_hash !~ '^[0-9a-f]{64}$' or p_version is null or p_rounds is null or p_seconds is null or p_seconds not between 15 and 3600 or array_ndims(p_teams) is distinct from 1 or array_lower(p_teams,1)<>1 then raise exception 'invalid request';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_user::text||':'||p_key::text,0));
 select * into prior from fantasy.transactions where user_id=p_user and idempotency_key=p_key;
 if found then if prior.operation<>'draft.configure' or prior.request_hash<>p_hash then raise exception 'idempotency conflict';end if;return prior.response;end if;
 select * into l from fantasy.leagues where id=p_league and owner_id=p_user and mode='draft' for update;
 if not found or l.version<>p_version then raise exception 'league unavailable or version conflict';end if;
 select count(*) into n from fantasy.teams where league_id=p_league;
 if n not between 2 and 64 or p_rounds not between l.lineup_size and l.max_roster or cardinality(p_teams)<>n or (select count(distinct x) from unnest(p_teams)x)<>n or exists(select 1 from unnest(p_teams)x where not exists(select 1 from fantasy.teams where id=x and league_id=p_league)) then raise exception 'invalid draft configuration';end if;
 if exists(select 1 from fantasy.teams t where t.league_id=p_league and (t.balance<>l.budget or exists(select 1 from fantasy.roster r where r.team_id=t.id))) then raise exception 'teams must be empty';end if;
 insert into fantasy.draft_config(league_id,rounds,turn_seconds,deadline) values(p_league,p_rounds,p_seconds,clock_timestamp()+make_interval(secs=>p_seconds));
 for i in 1..n loop insert into fantasy.draft_teams values(p_league,p_teams[i],i);end loop;
 insert into fantasy.draft_pool select p_league,p.id,p.price from fantasy.players p where p.active and exists(select 1 from fantasy.league_championships c where c.league_id=p_league and c.championship_id=p.championship_id);
 if (select count(*) from fantasy.draft_pool where league_id=p_league)<n*p_rounds then raise exception 'insufficient player pool';end if;
 update fantasy.leagues set version=version+1 where id=p_league returning * into l;
 receipt:=jsonb_build_object('ok',true,'version',l.version,'leagueId',p_league);
 insert into fantasy.transactions(user_id,idempotency_key,operation,request_hash,status,version,response) values(p_user,p_key,'draft.configure',p_hash,'committed',l.version,receipt);
 insert into fantasy.audit_log(actor_id,operation,entity_id) values(p_user,'draft.configure',p_league);
 return receipt;
end $$;
revoke all on function fantasy.configure_draft(uuid,uuid,uuid[],integer,integer,bigint,uuid,text) from public,anon,authenticated;
grant execute on function fantasy.configure_draft(uuid,uuid,uuid[],integer,integer,bigint,uuid,text) to fantasy_api;
create function fantasy.draft_guard() returns trigger language plpgsql security invoker set search_path=pg_catalog,fantasy as $$
begin
 perform 1 from fantasy.leagues where id=new.league_id for update;
 if exists(select 1 from fantasy.draft_config where league_id=new.league_id) then raise exception 'draft registration closed';end if;
 return new;
end $$;
create trigger draft_guard before insert on fantasy.teams for each row execute function fantasy.draft_guard();
revoke all on function fantasy.draft_guard() from public,anon,authenticated;
create function fantasy.draft_pick(p_user uuid,p_league uuid,p_team uuid,p_player uuid,p_version bigint,p_key uuid,p_hash text) returns jsonb
language plpgsql security definer set search_path=pg_catalog,fantasy as $$
declare d fantasy.draft_config%rowtype;t fantasy.teams%rowtype;prior fantasy.transactions%rowtype;n integer;idx integer;expected uuid;cost bigint;receipt jsonb;
begin
 if p_user is null or p_league is null or p_team is null or p_player is null or p_key is null or p_version is null or p_hash is null or p_hash !~ '^[0-9a-f]{64} raise exception 'invalid request';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_user::text||':'||p_key::text,0));
 select * into prior from fantasy.transactions where user_id=p_user and idempotency_key=p_key;
 if found then if prior.operation<>'draft.pick' or prior.request_hash<>p_hash then raise exception 'idempotency conflict';end if;return prior.response;end if;
 perform 1 from fantasy.leagues where id=p_league and mode='draft' for update;
 select * into d from fantasy.draft_config where league_id=p_league for update;
 if not found or d.version<>p_version then raise exception 'draft unavailable or version conflict';end if;
 if d.deadline<=clock_timestamp() then raise exception 'turn expired';end if;
 select count(*) into n from fantasy.draft_teams where league_id=p_league;
 if d.next_pick>n*d.rounds then raise exception 'draft complete';end if;
 idx:=(d.next_pick-1)%n;
 if ((d.next_pick-1)/n)%2=1 then idx:=n-1-idx;end if;
 select team_id into expected from fantasy.draft_teams where league_id=p_league and seed=idx+1;
 if expected is distinct from p_team then raise exception 'wrong turn';end if;
 select * into t from fantasy.teams where id=p_team and league_id=p_league and owner_id=p_user for update;
 if not found then raise exception 'team unavailable';end if;
 select price into cost from fantasy.draft_pool where league_id=p_league and player_id=p_player;
 if not found or exists(select 1 from fantasy.draft_picks where league_id=p_league and player_id=p_player) then raise exception 'player unavailable';end if;
 if t.balance<cost then raise exception 'insufficient budget';end if;
 insert into fantasy.draft_picks(league_id,pick_number,team_id,player_id,price) values(p_league,d.next_pick,p_team,p_player,cost);
 insert into fantasy.roster(team_id,player_id,purchase_price) values(p_team,p_player,cost);
 update fantasy.teams set balance=balance-cost,version=version+1 where id=p_team;
 update fantasy.draft_config set next_pick=next_pick+1,version=version+1,deadline=clock_timestamp()+make_interval(secs=>turn_seconds) where league_id=p_league returning * into d;
 receipt:=jsonb_build_object('ok',true,'version',d.version,'nextPick',d.next_pick,'complete',d.next_pick>n*d.rounds);
 insert into fantasy.transactions(user_id,idempotency_key,operation,request_hash,status,version,response) values(p_user,p_key,'draft.pick',p_hash,'committed',d.version,receipt);
 insert into fantasy.audit_log(actor_id,operation,entity_id) values(p_user,'draft.pick',p_player);
 return receipt;
end $$;
revoke all on function fantasy.draft_pick(uuid,uuid,uuid,uuid,bigint,uuid,text) from public,anon,authenticated;
grant execute on function fantasy.draft_pick(uuid,uuid,uuid,uuid,bigint,uuid,text) to fantasy_api;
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
 if exists(select 1 from fantasy.teams dt join fantasy.leagues dl on dl.id=dt.league_id where dt.id=p_team and dt.owner_id=p_user and dl.mode='draft') then raise exception 'draft market disabled';end if;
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
commit;
 then raise exception 'invalid request';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_user::text||':'||p_key::text,0));
 select * into prior from fantasy.transactions where user_id=p_user and idempotency_key=p_key;
 if found then if prior.operation<>'draft.pick' or prior.request_hash<>p_hash then raise exception 'idempotency conflict';end if;return prior.response;end if;
 perform 1 from fantasy.leagues where id=p_league and mode='draft' for update;
 select * into d from fantasy.draft_config where league_id=p_league for update;
 if not found or d.version<>p_version then raise exception 'draft unavailable or version conflict';end if;
 if d.deadline<=clock_timestamp() then raise exception 'turn expired';end if;
 select count(*) into n from fantasy.draft_teams where league_id=p_league;
 if d.next_pick>n*d.rounds then raise exception 'draft complete';end if;
 idx:=(d.next_pick-1)%n;
 if ((d.next_pick-1)/n)%2=1 then idx:=n-1-idx;end if;
 select team_id into expected from fantasy.draft_teams where league_id=p_league and seed=idx+1;
 if expected is distinct from p_team then raise exception 'wrong turn';end if;
 select * into t from fantasy.teams where id=p_team and league_id=p_league and owner_id=p_user for update;
 if not found then raise exception 'team unavailable';end if;
 select price into cost from fantasy.draft_pool where league_id=p_league and player_id=p_player;
 if not found or exists(select 1 from fantasy.draft_picks where league_id=p_league and player_id=p_player) then raise exception 'player unavailable';end if;
 if t.balance<cost then raise exception 'insufficient budget';end if;
 insert into fantasy.draft_picks(league_id,pick_number,team_id,player_id,price) values(p_league,d.next_pick,p_team,p_player,cost);
 insert into fantasy.roster(team_id,player_id,purchase_price) values(p_team,p_player,cost);
 update fantasy.teams set balance=balance-cost,version=version+1 where id=p_team;
 update fantasy.draft_config set next_pick=next_pick+1,version=version+1,deadline=clock_timestamp()+make_interval(secs=>turn_seconds) where league_id=p_league returning * into d;
 receipt:=jsonb_build_object('ok',true,'version',d.version,'nextPick',d.next_pick,'complete',d.next_pick>n*d.rounds);
 insert into fantasy.transactions(user_id,idempotency_key,operation,request_hash,status,version,response) values(p_user,p_key,'draft.pick',p_hash,'committed',d.version,receipt);
 insert into fantasy.audit_log(actor_id,operation,entity_id) values(p_user,'draft.pick',p_player);
 return receipt;
end $$;
revoke all on function fantasy.draft_pick(uuid,uuid,uuid,uuid,bigint,uuid,text) from public,anon,authenticated;
grant execute on function fantasy.draft_pick(uuid,uuid,uuid,uuid,bigint,uuid,text) to fantasy_api;
create or replace function fantasy.market_mutate(p_user uuid,p_team uuid,p_player uuid,p_operation text,p_version bigint,p_key uuid,p_hash text)
returns jsonb language plpgsql security invoker set search_path=pg_catalog,fantasy as $$
declare t fantasy.teams%rowtype; l fantasy.leagues%rowtype; p fantasy.players%rowtype; prior fantasy.transactions%rowtype; cost bigint; result jsonb;
begin
 if p_user is null or p_team is null or p_player is null or p_key is null or p_version is null or p_version<0 or p_operation is null or p_operation not in ('buy','sell') or p_hash is null or p_hash !~ '^[0-9a-f]{64} raise exception 'invalid request'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_user::text||':'||p_key::text,0));
 select * into prior from fantasy.transactions where user_id=p_user and idempotency_key=p_key;
 if found then
  if prior.operation<>p_operation or prior.request_hash<>p_hash then raise exception 'idempotency conflict'; end if;
  return prior.response;
 end if;
 if exists(select 1 from fantasy.teams t join fantasy.leagues l on l.id=t.league_id where t.id=p_team and t.owner_id=p_user and l.mode='draft') then raise exception 'draft market disabled';end if;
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
commit;
 then raise exception 'invalid request'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_user::text||':'||p_key::text,0));
 select * into prior from fantasy.transactions where user_id=p_user and idempotency_key=p_key;
 if found then
  if prior.operation<>p_operation or prior.request_hash<>p_hash then raise exception 'idempotency conflict'; end if;
  return prior.response;
 end if;
 if exists(select 1 from fantasy.teams t join fantasy.leagues l on l.id=t.league_id where t.id=p_team and t.owner_id=p_user and l.mode='draft') then raise exception 'draft market disabled';end if;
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
commit;
