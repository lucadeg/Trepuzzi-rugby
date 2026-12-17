begin;
-- Dedicated non-exposed schema: do not add fantasy_read to PostgREST exposed schemas.
create schema fantasy_read;
revoke all on schema fantasy_read from public,anon,authenticated;
grant usage on schema fantasy_read to authenticated;
create function fantasy_read.live_snapshot(p_round uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare v_user uuid:=auth.uid(); v_match uuid; v_tournament uuid; v_now timestamptz:=statement_timestamp(); v_result jsonb;
begin
 if v_user is null then raise exception 'NOT_MEMBER' using errcode='42501';end if;
 select r.match_id,r.tournament_id into v_match,v_tournament
 from public.fantasy_tournament_rounds r join public.fantasy_tournament_members m on m.tournament_id=r.tournament_id and m.user_id=v_user where r.id=p_round;
 if not found then raise exception 'NOT_MEMBER' using errcode='42501';end if;
 select jsonb_build_object('round_id',p_round,'tournament_id',v_tournament,'match_id',m.id,'status',m.status,'kickoff',m.kickoff,'home',case when h.verified then h.name end,'away',case when a.verified then a.name end,'sampled_at',v_now,
 'clock',case when c.match_id is null then null else jsonb_build_object('second',c.game_second,'revision',c.revision::text,'running',c.running,'observed_at',c.observed_at,'fresh',c.observed_at<=v_now and c.received_at<=v_now and v_now-c.observed_at<=interval '5 seconds' and v_now-c.received_at<=interval '5 seconds') end,
 'events',coalesce((select jsonb_agg(to_jsonb(x) order by x.game_second desc,x.id) from (
 select e.id,e.game_second,e.action_code,e.quantity::text as quantity,p.display_name,
 exists(select 1 from public.fantasy_tournament_picks k where k.player_id=e.player_id and k.lineup_id=(select l.id from public.fantasy_tournament_lineups l where l.round_id=p_round and l.user_id=v_user order by l.revision desc limit 1)) as in_lineup
 from (select distinct on (source_event_key) id,player_id,game_second,action_code,quantity,status from public.sport_match_actions where match_id=v_match order by source_event_key,revision desc) e
 join public.sport_player_registry p on p.id=e.player_id and p.verified
 where e.status='verified' order by e.game_second desc,e.id limit 41
 ) x),'[]'::jsonb),
 'cards',coalesce((select jsonb_agg(to_jsonb(x) order by x.acquired_at desc,x.id) from (
 select i.id,d.label,d.active,d.multiplier::text as multiplier,d.duration_seconds,i.acquired_at,
 (c2.inventory_id is not null) as consumed
 from public.fantasy_card_inventory i join public.fantasy_card_definitions d on d.id=i.card_id
 left join public.fantasy_card_consumptions c2 on c2.inventory_id=i.id
 where i.tournament_id=v_tournament and i.user_id=v_user order by i.acquired_at desc,i.id limit 51
 ) x),'[]'::jsonb),
 'score_available',false) into v_result
 from public.sport_match_registry m join public.sport_clubs h on h.id=m.home_club_id join public.sport_clubs a on a.id=m.away_club_id left join public.sport_match_clock c on c.match_id=m.id where m.id=v_match;
 if v_result is null then raise exception 'MATCH_NOT_FOUND' using errcode='22023';end if;
 return v_result;
end;$$;
revoke all on function fantasy_read.live_snapshot(uuid) from public,anon,authenticated,service_role;
grant execute on function fantasy_read.live_snapshot(uuid) to authenticated;
create function public.fantasy_live_snapshot(p_round uuid) returns jsonb
language sql stable security invoker set search_path='' as $$select fantasy_read.live_snapshot(p_round)$$;
revoke all on function public.fantasy_live_snapshot(uuid) from public,anon,authenticated,service_role;
grant execute on function public.fantasy_live_snapshot(uuid) to authenticated;
commit;
