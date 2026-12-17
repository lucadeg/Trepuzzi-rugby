begin;
create table fantasy.sessions (
 token_hash text primary key check(token_hash ~ '^[0-9a-f]{64}$'),
 user_id uuid not null references auth.users(id) on delete cascade,
 csrf_hash text not null check(csrf_hash ~ '^[0-9a-f]{64}$'),
 expires_at timestamptz not null,
 revoked_at timestamptz,
 created_at timestamptz not null default clock_timestamp()
);
create index fantasy_sessions_expiry on fantasy.sessions(expires_at);
create table fantasy.rate_windows (
 user_id uuid primary key references auth.users(id) on delete cascade,
 window_start timestamptz not null,
 hits integer not null check(hits>0)
);
alter table fantasy.sessions enable row level security;
alter table fantasy.rate_windows enable row level security;
revoke all on fantasy.sessions,fantasy.rate_windows from public,anon,authenticated;
commit;
