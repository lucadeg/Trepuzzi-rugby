begin;
create function fantasy_read.tournament_ranking(p_tournament uuid,p_offset integer default 0) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare v_rounds integer; v_ready integer; v_rows jsonb;
begin
 if not exists(select 1 from public.fantasy_tournament_members where tournament_id=p_tournament and user_id=auth.uid()) then raise exception 'TOURNAMENT_ACCESS_DENIED' using errcode='42501';end if;
 if p_offset is null or p_offset<0 or p_offset>1000000 then raise exception 'INVALID_OFFSET' using errcode='22023';end if;
 with rounds as (select r.id from public.fantasy_tournament_rounds r where r.tournament_id=p_tournament and r.locks_at<=statement_timestamp()),
 snapshots as (select r.id,s.results from rounds r join lateral(select n.results from fantasy_private.round_score_snapshots n where n.round_id=r.id order by n.revision desc limit 1)s on true join fantasy_private.score_dirty_rounds d on d.round_id=r.id and d.generation=d.processed_generation),
 totals as (select e->>'userId' as uid,sum((e->>'total')::numeric) as points,count(*) as rounds_scored from snapshots s cross join lateral jsonb_array_elements(s.results)e group by e->>'userId'),
 ranked as (select rank() over(order by points desc) as rank,md5(p_tournament::text||':'||uid) as entry_id,points,rounds_scored,uid=auth.uid()::text as is_self from totals),
 page as (select * from ranked order by rank,entry_id offset p_offset limit 25)
 select (select count(*) from rounds),(select count(*) from snapshots),coalesce((select jsonb_agg(to_jsonb(p) order by p.rank,p.entry_id) from page p),'[]'::jsonb) into v_rounds,v_ready,v_rows;
 return jsonb_build_object('tournament_id',p_tournament,'rounds_locked',v_rounds,'rounds_scored',v_ready,'status',case when v_ready=0 then 'unavailable' when v_ready<v_rounds then 'partial' else 'provisional' end,'rows',v_rows);
end;$$;
create function public.fantasy_tournament_ranking(p_tournament uuid,p_offset integer default 0) returns jsonb language sql stable security invoker set search_path='' as $$select fantasy_read.tournament_ranking(p_tournament,p_offset)$$;
revoke all on function fantasy_read.tournament_ranking(uuid,integer),public.fantasy_tournament_ranking(uuid,integer) from public,anon;
grant execute on function fantasy_read.tournament_ranking(uuid,integer),public.fantasy_tournament_ranking(uuid,integer) to authenticated;
commit;
