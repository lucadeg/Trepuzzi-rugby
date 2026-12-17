begin;
create or replace function fantasy_private.activate_tournament_card(p_inventory uuid,p_lineup uuid,p_player uuid,p_user uuid,p_second integer,p_event text) returns uuid language plpgsql security invoker set search_path='' as $$
declare i public.fantasy_card_inventory%rowtype; d public.fantasy_card_definitions%rowtype; l public.fantasy_tournament_lineups%rowtype; v_id uuid; v_status text;
begin
 if p_second is null or p_second not between 0 and 14400 or p_event is null or length(p_event) not between 1 and 200 then raise exception 'INVALID_ACTIVATION';end if;
 select * into l from public.fantasy_tournament_lineups where id=p_lineup and user_id=p_user;
 if not found then raise exception 'LINEUP_NOT_OWNED';end if;
 select m.status into v_status from public.fantasy_tournament_rounds r join public.sport_match_registry m on m.id=r.match_id where r.id=l.round_id and r.locks_at<=clock_timestamp() for share of r,m;
 if not found or v_status<>'live' then raise exception 'MATCH_NOT_LIVE';end if;
 perform 1 from public.fantasy_tournament_members where tournament_id=l.tournament_id and user_id=p_user for update;
 if not found then raise exception 'NOT_MEMBER';end if;
 if exists(select 1 from public.fantasy_tournament_lineups n where n.round_id=l.round_id and n.user_id=p_user and n.revision>l.revision) then raise exception 'STALE_LINEUP';end if;
 select * into i from public.fantasy_card_inventory where id=p_inventory and user_id=p_user and tournament_id=l.tournament_id for update;
 if not found then raise exception 'CARD_NOT_OWNED';end if;
 if exists(select 1 from public.fantasy_card_activations where inventory_id=p_inventory) or exists(select 1 from public.fantasy_tournament_card_activations where inventory_id=p_inventory) then raise exception 'CARD_ALREADY_USED';end if;
 select * into d from public.fantasy_card_definitions where id=i.card_id and active for share;
 if not found then raise exception 'CARD_INACTIVE';end if;
 if exists(select 1 from public.fantasy_tournament_card_activations a where a.lineup_id=p_lineup and a.player_id=p_player and a.action_ids && d.action_ids and a.starts_game_second<p_second+d.duration_seconds and a.ends_game_second>p_second) then raise exception 'CARD_OVERLAP';end if;
 insert into public.fantasy_tournament_card_activations(inventory_id,lineup_id,player_id,event_key,starts_game_second,ends_game_second,action_ids,multiplier,definition_version) values(p_inventory,p_lineup,p_player,p_event,p_second,p_second+d.duration_seconds,d.action_ids,d.multiplier,d.version) returning id into v_id;
 return v_id;
end;$$;
revoke all on function fantasy_private.activate_tournament_card(uuid,uuid,uuid,uuid,integer,text) from public,anon,authenticated;

revoke all on function fantasy_private.activate_tournament_card(uuid,uuid,uuid,uuid,integer,text) from service_role;
commit;
