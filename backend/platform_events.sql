begin;
create table public.platform_events(
 id uuid primary key default gen_random_uuid(),
 event_key text not null unique check(length(event_key) between 1 and 200),
 event_type text not null check(event_type ~ '^[a-z][a-z0-9_.]{2,100}$'),
 aggregate_id uuid not null,
 schema_version integer not null check(schema_version>0),
 payload jsonb not null check(jsonb_typeof(payload)='object'),
 occurred_at timestamptz not null,
 recorded_at timestamptz not null default now()
);
create table public.platform_event_deliveries(
 event_id uuid not null references public.platform_events(id),
 consumer text not null check(length(consumer) between 1 and 100),
 status text not null default 'pending' check(status in ('pending','processing','completed','failed','dead_letter')),
 attempts integer not null default 0 check(attempts>=0),
 next_attempt_at timestamptz not null default now(),
 error_code text,
 primary key(event_id,consumer)
);
create index platform_delivery_pending on public.platform_event_deliveries(next_attempt_at) where status in ('pending','failed');
alter table public.platform_events enable row level security;
alter table public.platform_event_deliveries enable row level security;
revoke all on public.platform_events,public.platform_event_deliveries from public,anon,authenticated;
grant select,insert on public.platform_events to service_role;
grant select,insert,update on public.platform_event_deliveries to service_role;
commit;