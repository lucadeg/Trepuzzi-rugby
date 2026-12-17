begin;
-- Keep generations monotonic even after acknowledgement.
alter table fantasy_private.score_dirty_rounds add column processed_generation bigint not null default 0 check(processed_generation>=0 and processed_generation<=generation);
create function fantasy_private.pending_score_rounds(p_limit integer default 10) returns table(round_id uuid,generation text)
language sql stable security definer set search_path='' as $$
 select d.round_id,d.generation::text from fantasy_private.score_dirty_rounds d
 join public.fantasy_tournament_rounds r on r.id=d.round_id
 join public.fantasy_tournaments t on t.id=r.tournament_id
 join fantasy_private.scoring_rule_versions v on v.version=t.rules_version
 where d.processed_generation<d.generation and r.locks_at<=statement_timestamp() and t.status in ('locked','active','completed')
 order by d.changed_at,d.round_id limit greatest(0,least(coalesce(p_limit,0),100))
$$;
create function fantasy_private.ack_score_round(p_round uuid,p_generation bigint,p_digest text) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 update fantasy_private.score_dirty_rounds d set processed_generation=p_generation
 where d.round_id=p_round and d.generation=p_generation and d.processed_generation<p_generation
 and exists(select 1 from fantasy_private.round_score_snapshots s where s.round_id=p_round and s.source_digest=p_digest and s.revision=(select max(n.revision) from fantasy_private.round_score_snapshots n where n.round_id=p_round));
 return found;
end;$$;
revoke all on function fantasy_private.pending_score_rounds(integer),fantasy_private.ack_score_round(uuid,bigint,text) from public,anon,authenticated;
grant execute on function fantasy_private.pending_score_rounds(integer),fantasy_private.ack_score_round(uuid,bigint,text) to service_role;
commit;
