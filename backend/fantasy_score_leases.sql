begin;
alter table fantasy_private.score_dirty_rounds add column lease_token uuid,add column lease_until timestamptz,add column attempts integer not null default 0,add column retry_at timestamptz not null default '-infinity';
create function fantasy_private.claim_score_rounds(p_limit integer,p_seconds integer) returns table(round_id uuid,generation text,token uuid)
language sql volatile security definer set search_path='' as $$
 with candidates as (
 select d.round_id from fantasy_private.score_dirty_rounds d join public.fantasy_tournament_rounds r on r.id=d.round_id join public.fantasy_tournaments t on t.id=r.tournament_id join fantasy_private.scoring_rule_versions v on v.version=t.rules_version
 where d.processed_generation<d.generation and r.locks_at<=statement_timestamp() and t.status in ('locked','active','completed') and d.retry_at<=clock_timestamp() and (d.lease_until is null or d.lease_until<=clock_timestamp())
 order by d.changed_at,d.round_id limit greatest(0,least(coalesce(p_limit,0),100)) for update of d skip locked
 ), claimed as (
 update fantasy_private.score_dirty_rounds d set lease_token=gen_random_uuid(),lease_until=clock_timestamp()+make_interval(secs=>greatest(10,least(coalesce(p_seconds,60),300))),attempts=least(d.attempts+1,1000)
 from candidates c where d.round_id=c.round_id returning d.round_id,d.generation,d.lease_token
 ) select c.round_id,c.generation::text,c.lease_token from claimed c
$$;
create function fantasy_private.finish_score_claim(p_round uuid,p_generation bigint,p_token uuid,p_digest text) returns boolean
language plpgsql security definer set search_path='' as $$
declare ok boolean;
begin
 perform 1 from fantasy_private.score_dirty_rounds d where d.round_id=p_round and d.lease_token=p_token and d.lease_until>clock_timestamp() for update;
 if not found then return false;end if;
 ok:=coalesce(fantasy_private.ack_score_round(p_round,p_generation,p_digest),false);
 update fantasy_private.score_dirty_rounds d set lease_token=null,lease_until=null,attempts=case when ok or d.generation<>p_generation then 0 else d.attempts end,retry_at=case when ok or d.generation<>p_generation then '-infinity'::timestamptz else clock_timestamp()+make_interval(secs=>least(300,2^least(d.attempts,8))::integer) end where d.round_id=p_round;
 return ok;
end;$$;
revoke execute on function fantasy_private.pending_score_rounds(integer),fantasy_private.ack_score_round(uuid,bigint,text) from service_role;
revoke all on function fantasy_private.claim_score_rounds(integer,integer),fantasy_private.finish_score_claim(uuid,bigint,uuid,text) from public,anon,authenticated;
grant execute on function fantasy_private.claim_score_rounds(integer,integer),fantasy_private.finish_score_claim(uuid,bigint,uuid,text) to service_role;
insert into fantasy_private.score_dirty_rounds(round_id) select id from public.fantasy_tournament_rounds on conflict do nothing;
commit;
