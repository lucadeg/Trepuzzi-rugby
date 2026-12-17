begin;
create function fantasy_private.store_round_projection(p_round uuid,p_input jsonb,p_digest text,p_results jsonb) returns bigint
language plpgsql security definer set search_path='' as $$
declare v_revision bigint; v_existing jsonb; v_version text;
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_round::text,0));
 if p_input is null or p_input is distinct from fantasy_private.round_projection_input(p_round) then raise exception 'STALE_PROJECTION';end if;
 v_version:=p_input->>'rulesVersion';
 if p_digest is null or p_digest !~ '^[0-9a-f]{64}$' or p_results is null or jsonb_typeof(p_results)<>'array' then raise exception 'INVALID_PROJECTION';end if;
 if jsonb_array_length(p_results)<>jsonb_array_length(p_input->'lineups') or exists(
 select 1 from jsonb_array_elements(p_input->'lineups') l where (select count(*) from jsonb_array_elements(p_results) s where s->>'userId'=l->>'userId' and s->>'lineupId'=l->>'id' and jsonb_typeof(s->'total')='number' and jsonb_typeof(s->'players')='array')<>1
 ) then raise exception 'INVALID_RESULTS';end if;
 select revision,results into v_revision,v_existing from fantasy_private.round_score_snapshots where round_id=p_round and source_digest=p_digest;
 if found then
 if v_existing is distinct from p_results then raise exception 'PROJECTION_CONFLICT';end if;
 return v_revision;
 end if;
 select coalesce(max(revision),0)+1 into v_revision from fantasy_private.round_score_snapshots where round_id=p_round;
 insert into fantasy_private.round_score_snapshots(round_id,revision,rules_version,source_digest,results) values(p_round,v_revision,v_version,p_digest,p_results);
 return v_revision;
end;$$;
revoke all on function fantasy_private.store_round_projection(uuid,jsonb,text,jsonb) from public,anon,authenticated;
grant execute on function fantasy_private.store_round_projection(uuid,jsonb,text,jsonb) to service_role;
commit;
