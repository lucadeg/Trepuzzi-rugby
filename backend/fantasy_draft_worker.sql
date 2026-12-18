begin;
do $role$ begin if not exists (select 1 from pg_roles where rolname='fantasy_draft_worker') then create role fantasy_draft_worker nologin noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls; end if; end $role$;
grant usage on schema fantasy to fantasy_draft_worker;
create function fantasy.expired_drafts(p_limit integer) returns table(league_id uuid,version bigint)
language plpgsql security definer set search_path=pg_catalog,fantasy as $$
begin
 if p_limit is null or p_limit not between 1 and 100 then raise exception 'invalid batch limit';end if;
 return query select d.league_id,d.version from fantasy.draft_config d
 where d.deadline<=clock_timestamp() and d.next_pick<=d.rounds*(select count(*) from fantasy.draft_teams t where t.league_id=d.league_id)
 order by d.deadline,d.league_id limit p_limit;
end $$;
revoke all on function fantasy.expired_drafts(integer) from public,anon,authenticated,fantasy_api;
grant execute on function fantasy.expired_drafts(integer) to fantasy_draft_worker;
grant execute on function fantasy.resolve_draft_timeout(uuid,bigint) to fantasy_draft_worker;
commit;
