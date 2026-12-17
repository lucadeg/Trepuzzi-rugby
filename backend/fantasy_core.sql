begin;
create schema fantasy;
revoke all on schema fantasy from public, anon, authenticated;
create table fantasy.profiles (
 user_id uuid primary key references auth.users(id) on delete cascade,
 display_name text not null check(char_length(trim(display_name)) between 3 and 80),
 role text not null check(role in ('player','fan')),
 created_at timestamptz not null default now()
);
create table fantasy.championships (
 id uuid primary key default gen_random_uuid(), name text not null, season text not null,
 source_url text not null, unique(name,season)
);
create table fantasy.players (
 id uuid primary key default gen_random_uuid(), championship_id uuid not null references fantasy.championships(id),
 display_name text not null, source_key text not null, price bigint not null check(price between 0 and 9007199254740991),
 active boolean not null default false, unique(championship_id,source_key)
);
create table fantasy.leagues (
 id uuid primary key default gen_random_uuid(), owner_id uuid not null references fantasy.profiles(user_id),
 name text not null check(char_length(trim(name)) between 3 and 80),
 mode text not null check(mode in ('classic','draft','head-to-head','season','knockout','weekly','private')),
 budget bigint not null check(budget between 0 and 9007199254740991),
 max_roster integer not null check(max_roster>0), lineup_size integer not null check(lineup_size between 1 and max_roster),
 max_teams integer not null check(max_teams between 2 and 1000),
 weights jsonb not null check(jsonb_typeof(weights)='object'),
 version bigint not null default 0 check(version>=0)
);
create table fantasy.league_championships (
 league_id uuid references fantasy.leagues(id) on delete cascade,
 championship_id uuid references fantasy.championships(id), primary key(league_id,championship_id)
);
create table fantasy.teams (
 id uuid primary key default gen_random_uuid(), league_id uuid not null references fantasy.leagues(id),
 owner_id uuid not null references fantasy.profiles(user_id), name text not null,
 balance bigint not null check(balance between 0 and 9007199254740991),
 version bigint not null default 0 check(version>=0), unique(league_id,owner_id)
);
create table fantasy.roster (
 team_id uuid references fantasy.teams(id) on delete cascade,
 player_id uuid references fantasy.players(id), purchase_price bigint not null check(purchase_price>=0),
 primary key(team_id,player_id)
);
create table fantasy.transactions (
 user_id uuid references auth.users(id), idempotency_key uuid not null,
 operation text not null, request_hash text not null check(request_hash ~ '^[0-9a-f]{64}$'),
 status text not null check(status in ('committed','rejected')),
 version bigint not null check(version>=0), response jsonb not null,
 created_at timestamptz not null default now(), primary key(user_id,idempotency_key)
);
do $$ declare t text; begin
 foreach t in array array['profiles','championships','players','leagues','league_championships','teams','roster','transactions'] loop
 execute format('alter table fantasy.%I enable row level security',t);
 execute format('revoke all on fantasy.%I from public, anon, authenticated',t);
 end loop;
end $$;
commit;
