begin;
create table public.membership_plans(id uuid primary key default gen_random_uuid(),slug text unique not null check(slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),name text not null,description text not null,price_cents integer not null check(price_cents>=0),currency text not null default 'EUR' check(currency='EUR'),billing_interval text not null check(billing_interval in ('month','year')),active boolean not null default false);
create table public.memberships(id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users(id),plan_id uuid not null references public.membership_plans(id),status text not null default 'pending' check(status in ('pending','active','past_due','cancelled','expired')),provider_subscription_id text unique,period_end timestamptz,created_at timestamptz not null default now(),check(status<>'active' or (provider_subscription_id is not null and period_end is not null)));
create index memberships_user_idx on public.memberships(user_id);
alter table public.membership_plans enable row level security;
alter table public.memberships enable row level security;
revoke all on public.membership_plans,public.memberships from public,anon,authenticated;
grant select on public.membership_plans to anon,authenticated;
grant select(id,user_id,plan_id,status,period_end,created_at) on public.memberships to authenticated;
create policy plans_public on public.membership_plans for select to anon,authenticated using(active);
create policy memberships_self on public.memberships for select to authenticated using(user_id=(select auth.uid()));
-- Billing and activation are server-only. No client mutation grants.
commit;