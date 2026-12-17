begin;
-- Apply after fantasy_invite_transactions.sql. Calendar creation is a privileged operation.
alter table fantasy.teams add constraint teams_id_league_unique unique(id,league_id);
create table fantasy.h2h_schedules(
 league_id uuid primary key references fantasy.leagues(id),
 win_points integer not null check(win_points between 1 and 100),
 draw_points integer not null check(draw_points between 0 and 100),
 loss_points integer not null check(loss_points between 0 and 100),
 created_at timestamptz not null default clock_timestamp(),
 check(win_points>draw_points and draw_points>=loss_points)
);
create table fantasy.h2h_matches(
 league_id uuid not null references fantasy.h2h_schedules(league_id),
 round_id uuid not null,
 slot integer not null check(slot>0),
 home_id uuid not null,
 away_id uuid,
 primary key(round_id,slot),
 foreign key(round_id,league_id) references fantasy.rounds(id,league_id),
 foreign key(home_id,league_id) references fantasy.teams(id,league_id),
 foreign key(away_id,league_id) references fantasy.teams(id,league_id),
 check(away_id is null or home_id<>away_id)
);
alter table fantasy.h2h_schedules enable row level security;
alter table fantasy.h2h_matches enable row level security;
revoke all on fantasy.h2h_schedules,fantasy.h2h_matches from public,anon,authenticated;
create policy h2h_schedule_read on fantasy.h2h_schedules for select to fantasy_api using(true);
create policy h2h_match_read on fantasy.h2h_matches for select to fantasy_api using(true);
grant select on fantasy.h2h_schedules,fantasy.h2h_matches to fantasy_api;
create function fantasy.h2h_freeze_enrollment() returns trigger
language plpgsql security invoker set search_path=pg_catalog,fantasy as $$
begin
 perform 1 from fantasy.leagues where id=new.league_id for update;
 if exists(select 1 from fantasy.h2h_schedules where league_id=new.league_id) then raise exception 'head-to-head registration closed'; end if;
 return new;
end $$;
create trigger h2h_freeze_enrollment before insert on fantasy.teams for each row execute function fantasy.h2h_freeze_enrollment();
revoke all on function fantasy.h2h_freeze_enrollment() from public,anon,authenticated;
create function fantasy.generate_h2h(p_league uuid,p_win integer,p_draw integer,p_loss integer) returns jsonb
language plpgsql security invoker set search_path=pg_catalog,fantasy as $$
declare l fantasy.leagues%rowtype; existing fantasy.h2h_schedules%rowtype; roster uuid[]; rounds uuid[]; n integer; j integer; k integer; a uuid; b uuid; last_team uuid;
begin
 select * into l from fantasy.leagues where id=p_league and mode='head-to-head' for update;
 if not found then raise exception 'head-to-head league unavailable'; end if;
 select * into existing from fantasy.h2h_schedules where league_id=p_league;
 if found then
 if (existing.win_points,existing.draw_points,existing.loss_points) is distinct from (p_win,p_draw,p_loss) then raise exception 'calendar already frozen with different rules'; end if;
 return jsonb_build_object('leagueId',p_league,'matches',(select count(*) from fantasy.h2h_matches where league_id=p_league),'replayed',true);
 end if;
 select array_agg(id order by id) into roster from fantasy.teams where league_id=p_league;
 n:=coalesce(cardinality(roster),0);
 if n<2 or n>64 then raise exception 'head-to-head requires 2 to 64 teams'; end if;
 if exists(select 1 from fantasy.rounds where league_id=p_league and locks_at<=clock_timestamp()) then raise exception 'registration closed'; end if;
 if n%2=1 then roster:=array_append(roster,null::uuid);n:=n+1;end if;
 select array_agg(id order by number) into rounds from fantasy.rounds where league_id=p_league;
 if coalesce(cardinality(rounds),0)<>n-1 then raise exception 'round count must equal calendar length'; end if;
 insert into fantasy.h2h_schedules values(p_league,p_win,p_draw,p_loss,clock_timestamp());
 for j in 1..n-1 loop
 for k in 1..n/2 loop
 a:=roster[k];b:=roster[n+1-k];
 if a is null then a:=b;b:=null;end if;
 insert into fantasy.h2h_matches(league_id,round_id,slot,home_id,away_id) values(p_league,rounds[j],k,a,b);
 end loop;
 last_team:=roster[n];roster:=array[roster[1],last_team]||roster[2:n-1];
 end loop;
 update fantasy.leagues set version=version+1 where id=p_league;
 insert into fantasy.audit_log(operation,entity_id) values('h2h.generate',p_league);
 return jsonb_build_object('leagueId',p_league,'matches',(select count(*) from fantasy.h2h_matches where league_id=p_league),'replayed',false);
end $$;
revoke all on function fantasy.generate_h2h(uuid,integer,integer,integer) from public,anon,authenticated,fantasy_api;
commit;
