begin;
-- Read-only input contract. No caller-supplied scores or identity.
create function fantasy_private.round_projection_input(p_round uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare v_match uuid; v_version text; v_rules jsonb;
begin
 select r.match_id,t.rules_version into v_match,v_version from public.fantasy_tournament_rounds r join public.fantasy_tournaments t on t.id=r.tournament_id where r.id=p_round and r.locks_at<=statement_timestamp() and t.status in ('locked','active','completed');
 if not found then raise exception 'ROUND_NOT_ELIGIBLE'; end if;
 select rules into v_rules from fantasy_private.scoring_rule_versions where version=v_version;
 if not found then raise exception 'RULES_NOT_APPROVED'; end if;
 return jsonb_build_object('roundId',p_round,'rulesVersion',v_version,'rules',v_rules,
 'events',coalesce((select jsonb_agg(jsonb_build_object('key',a.source_event_key,'revision',a.revision,'second',a.game_second,'status',a.status,'playerId',a.player_id,'action',a.action_code,'quantity',a.quantity) order by a.source_event_key,a.revision) from public.sport_match_actions a where a.match_id=v_match),'[]'::jsonb),
 'lineups',coalesce((select jsonb_agg(jsonb_build_object('id',l.id,'userId',l.user_id,
 'picks',coalesce((select jsonb_agg(jsonb_build_object('playerId',p.player_id,'slot',p.slot,'captain',p.captain) order by p.slot) from public.fantasy_tournament_picks p where p.lineup_id=l.id),'[]'::jsonb),
 'cards',coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'playerId',c.player_id,'actions',c.action_ids,'start',c.starts_game_second,'end',c.ends_game_second,'multiplier',c.multiplier) order by c.id) from public.fantasy_tournament_card_activations c where c.lineup_id=l.id),'[]'::jsonb)) order by l.user_id)
 from (select distinct on (user_id) * from public.fantasy_tournament_lineups where round_id=p_round order by user_id,revision desc) l),'[]'::jsonb));
end;$$;
revoke all on function fantasy_private.round_projection_input(uuid) from public,anon,authenticated;
grant execute on function fantasy_private.round_projection_input(uuid) to service_role;
commit;
