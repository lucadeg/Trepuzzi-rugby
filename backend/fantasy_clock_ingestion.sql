begin;
create function fantasy_private.ingest_match_clock(p_match uuid,p_second integer,p_revision bigint,p_source text,p_observed timestamptz,p_running boolean) returns text language plpgsql security invoker set search_path='' as $$
declare c public.sport_match_clock%rowtype;
begin
 if p_match is null or p_second is null or p_second not between 0 and 14400 or p_revision is null or p_revision<1 or p_source is null or length(p_source) not between 1 and 200 or p_observed is null or p_observed>clock_timestamp() or p_running is null then raise exception 'INVALID_CLOCK_EVENT';end if;
 perform 1 from public.sport_match_registry where id=p_match for update;
 if not found then raise exception 'MATCH_NOT_FOUND';end if;
 select * into c from public.sport_match_clock where match_id=p_match for update;
 if found then
 if p_revision=c.revision and p_source=c.source_event_key and p_second=c.game_second and p_observed=c.observed_at and p_running=c.running then return 'DUPLICATE';end if;
 if p_revision<=c.revision then raise exception 'CLOCK_REVISION_CONFLICT';end if;
 if p_second<c.game_second or p_observed<c.observed_at then raise exception 'CLOCK_REGRESSION';end if;
 end if;
 insert into public.sport_match_clock(match_id,game_second,revision,source_event_key,observed_at,running) values(p_match,p_second,p_revision,p_source,p_observed,p_running)
 on conflict(match_id) do update set game_second=excluded.game_second,revision=excluded.revision,source_event_key=excluded.source_event_key,observed_at=excluded.observed_at,running=excluded.running,received_at=clock_timestamp();
 return 'ACCEPTED';
end;$$;
revoke all on function fantasy_private.ingest_match_clock(uuid,integer,bigint,text,timestamptz,boolean) from public,anon,authenticated,service_role;
-- No provider grant until source authentication and lock ordering are verified.
commit;