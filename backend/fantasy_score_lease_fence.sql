begin;
create function fantasy_private.store_claimed_projection(p_round uuid,p_generation bigint,p_token uuid,p_input jsonb,p_digest text,p_results jsonb) returns bigint
language plpgsql security definer set search_path='' as $$
begin
 perform 1 from fantasy_private.score_dirty_rounds d where d.round_id=p_round and d.generation=p_generation and d.lease_token=p_token and d.lease_until>clock_timestamp() for update;
 if not found then raise exception 'INVALID_SCORE_LEASE';end if;
 return fantasy_private.store_round_projection(p_round,p_input,p_digest,p_results);
end;$$;
revoke execute on function fantasy_private.store_round_projection(uuid,jsonb,text,jsonb) from service_role;
revoke all on function fantasy_private.store_claimed_projection(uuid,bigint,uuid,jsonb,text,jsonb) from public,anon,authenticated;
grant execute on function fantasy_private.store_claimed_projection(uuid,bigint,uuid,jsonb,text,jsonb) to service_role;
commit;
