begin;
create function fantasy.recalculate_round(p_round uuid)
returns jsonb language plpgsql security invoker set search_path=pg_catalog,fantasy as $$
declare r fantasy.rounds%rowtype; l fantasy.leagues%rowtype; n integer;
begin
 select * into r from fantasy.rounds where id=p_round for update;
 if not found or r.locks_at>clock_timestamp() then raise exception 'round unavailable or not locked'; end if;
 select * into strict l from fantasy.leagues where id=r.league_id for share;
 if exists(select 1 from fantasy.sport_events e join fantasy.fixtures f on f.id=e.fixture_id join fantasy.players p on p.id=e.player_id where f.round_id=r.id and not exists(select 1 from fantasy.league_championships c where c.league_id=l.id and c.championship_id=p.championship_id)) then raise exception 'event outside eligible championships'; end if;
 delete from fantasy.player_scores where round_id=r.id;
 insert into fantasy.player_scores(round_id,player_id,points)
 select r.id,e.player_id,sum(e.quantity::bigint*(l.weights->>e.event_type)::bigint)
 from fantasy.sport_events e join fantasy.fixtures f on f.id=e.fixture_id where f.round_id=r.id group by e.player_id;
 delete from fantasy.team_scores where round_id=r.id;
 insert into fantasy.team_scores(round_id,team_id,points)
 select r.id,t.id,coalesce(sum(case when m.starter then coalesce(s.points,0) else 0 end),0)
 from fantasy.teams t left join fantasy.lineups x on x.team_id=t.id and x.round_id=r.id
 left join fantasy.lineup_members m on m.lineup_id=x.id
 left join fantasy.player_scores s on s.round_id=r.id and s.player_id=m.player_id
 where t.league_id=l.id group by t.id;
 get diagnostics n=row_count;
 insert into fantasy.audit_log(operation,entity_id) values('round.recalculate',r.id);
 return jsonb_build_object('roundId',r.id,'teams',n);
end $$;
create function fantasy.league_standings(p_league uuid)
returns table(team_id uuid,points numeric,rank bigint) language sql stable security invoker set search_path=pg_catalog,fantasy as $$
 select t.id,coalesce(sum(s.points),0),rank() over(order by coalesce(sum(s.points),0) desc)
 from fantasy.teams t left join fantasy.team_scores s on s.team_id=t.id
 left join fantasy.rounds r on r.id=s.round_id
 where t.league_id=p_league and (r.id is null or r.league_id=p_league)
 group by t.id order by 2 desc,t.id
$$;
revoke all on function fantasy.recalculate_round(uuid),fantasy.league_standings(uuid) from public,anon,authenticated;
commit;
