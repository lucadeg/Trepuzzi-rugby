begin;
create function fantasy_read.round_ranking(p_round uuid,p_offset integer default 0) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare v_tournament uuid; v_revision bigint; v_results jsonb; v_pending boolean;
begin
 select r.tournament_id into v_tournament from public.fantasy_tournament_rounds r join public.fantasy_tournament_members m on m.tournament_id=r.tournament_id and m.user_id=auth.uid() where r.id=p_round;
 if not found then raise exception 'ROUND_ACCESS_DENIED' using errcode='42501';end if;
 if p_offset is null or p_offset<0 or p_offset>1000000 then raise exception 'INVALID_OFFSET' using errcode='22023';end if;
 select s.revision,s.results into v_revision,v_results from fantasy_private.round_score_snapshots s where s.round_id=p_round order by s.revision desc limit 1;
 select coalesce((select d.generation>d.processed_generation from fantasy_private.score_dirty_rounds d where d.round_id=p_round),true) into v_pending;
 return jsonb_build_object('round_id',p_round,'revision',v_revision::text,'status',case when v_revision is null then 'unavailable' when v_pending then 'stale' else 'provisional' end,'rows',coalesce((select jsonb_agg(to_jsonb(x) order by x.rank,x.entry_id) from (
 select rank() over(order by (e->>'total')::numeric desc) as rank,e->>'lineupId' as entry_id,(e->>'total')::numeric as points,(e->>'userId'=auth.uid()::text) as is_self
 from jsonb_array_elements(v_results) e order by (e->>'total')::numeric desc,e->>'lineupId' offset p_offset limit 25
 ) x),'[]'::jsonb));
end;$$;
create function public.fantasy_round_ranking(p_round uuid,p_offset integer default 0) returns jsonb
language sql stable security invoker set search_path='' as $$select fantasy_read.round_ranking(p_round,p_offset)$$;
revoke all on function fantasy_read.round_ranking(uuid,integer),public.fantasy_round_ranking(uuid,integer) from public,anon;
grant execute on function fantasy_read.round_ranking(uuid,integer),public.fantasy_round_ranking(uuid,integer) to authenticated;
commit;
