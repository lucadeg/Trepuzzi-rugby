begin;
create function fantasy_read.score_history(p_round uuid,p_offset integer default 0) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if not exists(select 1 from public.fantasy_tournament_rounds r join public.fantasy_tournament_members m on m.tournament_id=r.tournament_id and m.user_id=auth.uid() where r.id=p_round) then raise exception 'ROUND_ACCESS_DENIED' using errcode='42501';end if;
 if p_offset is null or p_offset<0 or p_offset>1000000 then raise exception 'INVALID_OFFSET' using errcode='22023';end if;
 return jsonb_build_object('round_id',p_round,'rows',coalesce((select jsonb_agg(to_jsonb(x) order by x.revision_number desc) from (
 select s.revision as revision_number,s.revision::text as revision,s.rules_version,s.calculated_at,e->'total' as points,e->>'lineupId' as lineup_id
 from fantasy_private.round_score_snapshots s cross join lateral jsonb_array_elements(s.results)e
 where s.round_id=p_round and e->>'userId'=auth.uid()::text
 order by s.revision desc offset p_offset limit 25
 )x),'[]'::jsonb));
end;$$;
create function public.fantasy_score_history(p_round uuid,p_offset integer default 0) returns jsonb language sql stable security invoker set search_path='' as $$select fantasy_read.score_history(p_round,p_offset)$$;
revoke all on function fantasy_read.score_history(uuid,integer),public.fantasy_score_history(uuid,integer) from public,anon;
grant execute on function fantasy_read.score_history(uuid,integer),public.fantasy_score_history(uuid,integer) to authenticated;
commit;
