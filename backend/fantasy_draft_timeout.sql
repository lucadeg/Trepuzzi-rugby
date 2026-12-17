begin;
create table fantasy.draft_skips(
 league_id uuid not null,pick_number integer not null,team_id uuid not null,
 skipped_at timestamptz not null default clock_timestamp(),
 primary key(league_id,pick_number),
 foreign key(league_id,team_id) references fantasy.draft_teams(league_id,team_id)
);
alter table fantasy.draft_skips enable row level security;
revoke all on fantasy.draft_skips from public,anon,authenticated;
create policy draft_skip_read on fantasy.draft_skips for select to fantasy_api using(true);
grant select on fantasy.draft_skips to fantasy_api;
create function fantasy.resolve_draft_timeout(p_league uuid,p_version bigint) returns jsonb
language plpgsql security definer set search_path=pg_catalog,fantasy as $$
declare d fantasy.draft_config%rowtype;t fantasy.teams%rowtype;n integer;idx integer;chosen uuid;cost bigint;receipt jsonb;
begin
 if p_league is null or p_version is null or p_version<0 then raise exception 'invalid request';end if;
 perform 1 from fantasy.leagues where id=p_league and mode='draft' for update;
 select * into d from fantasy.draft_config where league_id=p_league for update;
 if not found or d.version<>p_version then raise exception 'draft unavailable or version conflict';end if;
 select count(*) into n from fantasy.draft_teams where league_id=p_league;
 if n<2 or d.next_pick>n*d.rounds then raise exception 'draft complete or invalid';end if;
 if d.deadline>clock_timestamp() then raise exception 'turn not expired';end if;
 idx:=(d.next_pick-1)%n;
 if ((d.next_pick-1)/n)%2=1 then idx:=n-1-idx;end if;
 select tm.* into strict t from fantasy.teams tm join fantasy.draft_teams dt on dt.team_id=tm.id where dt.league_id=p_league and dt.seed=idx+1 for update of tm;
 select dp.player_id,dp.price into chosen,cost from fantasy.draft_pool dp
 where dp.league_id=p_league and dp.price<=t.balance and not exists(select 1 from fantasy.draft_picks p where p.league_id=p_league and p.player_id=dp.player_id)
 order by dp.price asc,dp.player_id limit 1;
 if chosen is null then
 insert into fantasy.draft_skips(league_id,pick_number,team_id) values(p_league,d.next_pick,t.id);
 else
 insert into fantasy.draft_picks(league_id,pick_number,team_id,player_id,price) values(p_league,d.next_pick,t.id,chosen,cost);
 insert into fantasy.roster(team_id,player_id,purchase_price) values(t.id,chosen,cost);
 update fantasy.teams set balance=balance-cost,version=version+1 where id=t.id;
 end if;
 update fantasy.draft_config set next_pick=next_pick+1,version=version+1,deadline=clock_timestamp()+make_interval(secs=>turn_seconds) where league_id=p_league returning * into d;
 insert into fantasy.audit_log(actor_id,operation,entity_id) values(null,case when chosen is null then 'draft.timeout.skip' else 'draft.timeout.pick' end,p_league);
 receipt:=jsonb_build_object('ok',true,'version',d.version,'nextPick',d.next_pick,'complete',d.next_pick>n*d.rounds,'teamId',t.id,'playerId',chosen,'skipped',chosen is null);
 return receipt;
end $$;
revoke all on function fantasy.resolve_draft_timeout(uuid,bigint) from public,anon,authenticated,fantasy_api;
commit;
