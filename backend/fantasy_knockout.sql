begin;
create table fantasy.knockout_config(
 league_id uuid primary key references fantasy.leagues(id),
 tie_break text not null check(tie_break in ('manual','higher-seed')),
 created_at timestamptz not null default clock_timestamp()
);
create table fantasy.knockout_seeds(
 league_id uuid not null references fantasy.knockout_config(league_id),
 team_id uuid not null,
 seed integer not null check(seed between 1 and 64),
 primary key(league_id,team_id),unique(league_id,seed),
 foreign key(team_id,league_id) references fantasy.teams(id,league_id)
);
alter table fantasy.knockout_config enable row level security;
alter table fantasy.knockout_seeds enable row level security;
revoke all on fantasy.knockout_config,fantasy.knockout_seeds from public,anon,authenticated;
create policy knockout_config_read on fantasy.knockout_config for select to fantasy_api using(true);
create policy knockout_seeds_read on fantasy.knockout_seeds for select to fantasy_api using(true);
grant select on fantasy.knockout_config,fantasy.knockout_seeds to fantasy_api;
create function fantasy.knockout_freeze() returns trigger language plpgsql security invoker set search_path=pg_catalog,fantasy as $$
begin
 perform 1 from fantasy.leagues where id=new.league_id for update;
 if exists(select 1 from fantasy.knockout_config where league_id=new.league_id) then raise exception 'knockout registration closed';end if;
 return new;
end $$;
create trigger knockout_freeze before insert on fantasy.teams for each row execute function fantasy.knockout_freeze();
revoke all on function fantasy.knockout_freeze() from public,anon,authenticated;
create function fantasy.configure_knockout(p_user uuid,p_league uuid,p_seeds uuid[],p_dates timestamptz[],p_tie text,p_version bigint,p_key uuid,p_hash text) returns jsonb
language plpgsql security definer set search_path=pg_catalog,fantasy as $$
declare l fantasy.leagues%rowtype; prior fantasy.transactions%rowtype;n integer;depth integer;i integer;receipt jsonb;
begin
 if p_user is null or p_league is null or p_key is null or p_hash is null or p_hash !~ '^[0-9a-f]{64}$' or p_version is null or p_version<0 or p_tie is null or p_tie not in ('manual','higher-seed') or array_ndims(p_seeds) is distinct from 1 or array_ndims(p_dates) is distinct from 1 or array_lower(p_seeds,1)<>1 or array_lower(p_dates,1)<>1 then raise exception 'invalid request';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_user::text||':'||p_key::text,0));
 select * into prior from fantasy.transactions where user_id=p_user and idempotency_key=p_key;
 if found then
 if prior.operation<>'knockout.configure' or prior.request_hash<>p_hash then raise exception 'idempotency conflict';end if;
 return prior.response;
 end if;
 select * into l from fantasy.leagues where id=p_league and owner_id=p_user and mode='knockout' for update;
 if not found or l.version<>p_version then raise exception 'league unavailable or version conflict';end if;
 if exists(select 1 from fantasy.knockout_config where league_id=p_league) or exists(select 1 from fantasy.rounds where league_id=p_league) then raise exception 'knockout already initialized';end if;
 select count(*) into n from fantasy.teams where league_id=p_league;
 if n<2 or n>64 or cardinality(p_seeds)<>n or (select count(distinct x) from unnest(p_seeds) x)<>n or exists(select 1 from unnest(p_seeds) x where not exists(select 1 from fantasy.teams t where t.id=x and t.league_id=p_league)) then raise exception 'invalid seeds';end if;
 depth:=ceil(log(2,n::numeric));
 if cardinality(p_dates)<>depth then raise exception 'invalid round count';end if;
 insert into fantasy.knockout_config(league_id,tie_break) values(p_league,p_tie);
 for i in 1..n loop insert into fantasy.knockout_seeds values(p_league,p_seeds[i],i);end loop;
 for i in 1..depth loop
 if p_dates[i] is null or not isfinite(p_dates[i]) or p_dates[i]<=clock_timestamp() or (i>1 and p_dates[i]<=p_dates[i-1]) then raise exception 'invalid round chronology';end if;
 insert into fantasy.rounds(league_id,number,locks_at) values(p_league,i,p_dates[i]);
 end loop;
 update fantasy.leagues set version=version+1 where id=p_league returning * into l;
 receipt:=jsonb_build_object('ok',true,'version',l.version,'leagueId',p_league,'roundCount',depth);
 insert into fantasy.transactions(user_id,idempotency_key,operation,request_hash,status,version,response) values(p_user,p_key,'knockout.configure',p_hash,'committed',l.version,receipt);
 insert into fantasy.audit_log(actor_id,operation,entity_id) values(p_user,'knockout.configure',p_league);
 return receipt;
end $$;
revoke all on function fantasy.configure_knockout(uuid,uuid,uuid[],timestamptz[],text,bigint,uuid,text) from public,anon,authenticated;
grant execute on function fantasy.configure_knockout(uuid,uuid,uuid[],timestamptz[],text,bigint,uuid,text) to fantasy_api;
commit;
