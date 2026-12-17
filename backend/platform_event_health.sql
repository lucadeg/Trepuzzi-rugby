begin;
create function fantasy_private.event_health()
returns table(delivery_status text,total bigint,oldest_due_at timestamptz,expired_leases bigint)
language sql security definer set search_path='' as $$
 select d.status,count(*),min(d.next_attempt_at) filter(where d.status in ('pending','failed')),count(*) filter(where d.status='processing' and d.lease_until<=clock_timestamp())
 from public.platform_event_deliveries d where d.consumer='fantasy_projection' group by d.status;
$$;
revoke all on function fantasy_private.event_health() from public,anon,authenticated;
grant execute on function fantasy_private.event_health() to service_role;
commit;
