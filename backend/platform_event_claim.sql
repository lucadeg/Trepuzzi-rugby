begin;
alter table public.platform_event_deliveries add column lease_token uuid,add column lease_until timestamptz;
alter table public.platform_event_deliveries add constraint delivery_lease_consistency check ((status='processing' and lease_token is not null and lease_until is not null) or (status<>'processing' and lease_token is null and lease_until is null));
create index platform_delivery_expired on public.platform_event_deliveries(consumer,lease_until) where status='processing';
create function fantasy_private.claim_events(p_consumer text,p_limit integer,p_lease_seconds integer)
returns table(event_id uuid,lease_token uuid,attempts integer,event_type text,payload jsonb)
language plpgsql security definer set search_path='' as $$
begin
 if p_consumer is null or p_consumer not in ('fantasy_projection') or p_limit is null or p_limit not between 1 and 100 or p_lease_seconds is null or p_lease_seconds not between 5 and 300 then raise exception 'INVALID_INPUT';end if;
 update public.platform_event_deliveries d set status='dead_letter',lease_token=null,lease_until=null,error_code='ATTEMPTS_EXHAUSTED'
 where d.consumer=p_consumer and d.attempts>=5 and ((d.status='processing' and d.lease_until<=clock_timestamp()) or (d.status in ('pending','failed') and d.next_attempt_at<=clock_timestamp()));
 return query with candidates as (
 select d.event_id,d.consumer from public.platform_event_deliveries d where d.consumer=p_consumer and d.attempts<5 and ((d.status in ('pending','failed') and d.next_attempt_at<=clock_timestamp()) or (d.status='processing' and d.lease_until<=clock_timestamp()))
 order by d.next_attempt_at,d.event_id limit p_limit for update skip locked
 ), claimed as (
 update public.platform_event_deliveries d set status='processing',attempts=d.attempts+1,lease_token=gen_random_uuid(),lease_until=clock_timestamp()+make_interval(secs=>p_lease_seconds),error_code=null from candidates c where d.event_id=c.event_id and d.consumer=c.consumer returning d.event_id,d.lease_token,d.attempts
 ) select c.event_id,c.lease_token,c.attempts,e.event_type,e.payload from claimed c join public.platform_events e on e.id=c.event_id;
end;$$;
revoke all on function fantasy_private.claim_events(text,integer,integer) from public,anon,authenticated;
grant execute on function fantasy_private.claim_events(text,integer,integer) to service_role;
commit;
