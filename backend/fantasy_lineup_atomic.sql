begin;
create function fantasy_private.submit_lineup(p_round uuid,p_user uuid,p_picks jsonb) returns uuid language plpgsql security invoker set search_path='' as $$
declare v_tournament uuid;v_lock timestamptz;v_id uuid;v_revision integer;v_status text;
begin
 if jsonb_typeof(p_picks) is distinct from 'array' then raise exception 'INVALID_PICKS';end if;
 if jsonb_array_length(p_picks)<>15 then raise exception 'INVALID_LINEUP_SIZE';end if;
 select tournament_id,locks_at into v_tournament,v_lock from public.fantasy_tournament_rounds where id=p_round for share;
 if not found then raise exception 'ROUND_NOT_FOUND';end if;
 select status into v_status from public.fantasy_tournaments where id=v_tournament for share;
 if v_status not in ('registration','active','locked') then raise exception 'TOURNAMENT_CLOSED';end if;
 perform 1 from public.fantasy_tournament_members where tournament_id=v_tournament and user_id=p_user for update;
 if not found then raise exception 'NOT_MEMBER';end if;
 if clock_timestamp()>=v_lock then raise exception 'LINEUP_LOCKED';end if;
 if exists(select 1 from jsonb_array_elements(p_picks) x where jsonb_typeof(x) is distinct from 'object' or jsonb_typeof(x->'player_id') is distinct from 'string' or jsonb_typeof(x->'slot') is distinct from 'number' or jsonb_typeof(x->'captain') is distinct from 'boolean') then raise exception 'INVALID_PICK';end if;
 if (select count(*) from jsonb_array_elements(p_picks) x where (x->>'captain')::boolean)<>1 then raise exception 'INVALID_CAPTAIN_COUNT';end if;
 if exists(select 1 from jsonb_array_elements(p_picks) x where (x->>'slot')::numeric not between 1 and 15 or mod((x->>'slot')::numeric,1)<>0) then raise exception 'INVALID_SLOT';end if;
 select coalesce(max(revision),0)+1 into v_revision from public.fantasy_tournament_lineups where round_id=p_round and user_id=p_user;
 insert into public.fantasy_tournament_lineups(round_id,tournament_id,user_id,revision) values(p_round,v_tournament,p_user,v_revision) returning id into v_id;
 insert into public.fantasy_tournament_picks(lineup_id,tournament_id,user_id,player_id,slot,captain)
 select v_id,v_tournament,p_user,(x->>'player_id')::uuid,(x->>'slot')::integer,(x->>'captain')::boolean from jsonb_array_elements(p_picks) x;
 return v_id;
end;$$;
revoke all on function fantasy_private.submit_lineup(uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function fantasy_private.submit_lineup(uuid,uuid,jsonb) to service_role;
commit;