begin;
create table fantasy_private.fantasy_activity_projection(
 event_id uuid primary key references public.platform_events(id),
 user_id uuid not null references auth.users(id),
 event_type text not null check(event_type in ('fantasy.player.purchased','fantasy.lineup.submitted')),
 aggregate_id uuid not null,
 occurred_at timestamptz not null,
 projected_at timestamptz not null default clock_timestamp()
);
alter table fantasy_private.fantasy_activity_projection enable row level security;
revoke all on fantasy_private.fantasy_activity_projection from public,anon,authenticated,service_role;
create function fantasy_private.project_fantasy_event(p_event uuid,p_token uuid)
returns text language plpgsql security definer set search_path='' as $$
declare v_event public.platform_events%rowtype;
begin
 perform 1 from public.platform_event_deliveries d where d.event_id=p_event and d.consumer='fantasy_projection' and d.status='processing' and d.lease_token=p_token and d.lease_until>clock_timestamp() for update;
 if not found then raise exception 'EVENT_LEASE_LOST';end if;
 select * into strict v_event from public.platform_events where id=p_event;
 if v_event.schema_version<>1 or v_event.event_type not in ('fantasy.player.purchased','fantasy.lineup.submitted') then raise exception 'UNSUPPORTED_EVENT';end if;
 insert into fantasy_private.fantasy_activity_projection(event_id,user_id,event_type,aggregate_id,occurred_at)
 values(v_event.id,(v_event.payload->>'userId')::uuid,v_event.event_type,v_event.aggregate_id,v_event.occurred_at)
 on conflict(event_id) do nothing;
 return fantasy_private.finish_event(p_event,'fantasy_projection',p_token,true,null);
end;$$;
revoke all on function fantasy_private.project_fantasy_event(uuid,uuid) from public,anon,authenticated;
grant execute on function fantasy_private.project_fantasy_event(uuid,uuid) to service_role;
commit;
