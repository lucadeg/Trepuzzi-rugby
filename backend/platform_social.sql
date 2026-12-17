begin;
create table public.social_profiles(user_id uuid primary key references auth.users(id) on delete cascade,handle text unique not null check(handle ~ '^[a-z0-9_]{3,30}$'),display_name text not null check(length(trim(display_name)) between 1 and 80),discoverable boolean not null default false,adult_verified boolean not null default false);
create table public.social_follows(follower_id uuid references public.social_profiles(user_id) on delete cascade,followed_id uuid references public.social_profiles(user_id) on delete cascade,created_at timestamptz not null default now(),primary key(follower_id,followed_id),check(follower_id<>followed_id));
create table public.social_blocks(blocker_id uuid references public.social_profiles(user_id) on delete cascade,blocked_id uuid references public.social_profiles(user_id) on delete cascade,primary key(blocker_id,blocked_id),check(blocker_id<>blocked_id));
alter table public.social_profiles enable row level security;
alter table public.social_follows enable row level security;
alter table public.social_blocks enable row level security;
revoke all on public.social_profiles,public.social_follows,public.social_blocks from public,anon,authenticated;
grant select(user_id,handle,display_name,discoverable) on public.social_profiles to authenticated;
grant select on public.social_follows,public.social_blocks to authenticated;
create policy own_profile on public.social_profiles for select to authenticated using(user_id=auth.uid());
create policy own_follows on public.social_follows for select to authenticated using(follower_id=auth.uid());
create policy own_blocks on public.social_blocks for select to authenticated using(blocker_id=auth.uid());
-- Discovery and mutation intentionally disabled until server-side eligibility and bidirectional block checks exist.
commit;