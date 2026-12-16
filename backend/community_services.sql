begin;
create table public.services(id uuid primary key default gen_random_uuid(),slug text unique not null check(slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),name text not null,description text not null,published boolean not null default false);
create table public.service_requests(id uuid primary key default gen_random_uuid(),service_id uuid not null references public.services(id),user_id uuid not null references auth.users(id),message text not null check(length(trim(message)) between 1 and 2000),status text not null default 'pending' check(status in ('pending','accepted','declined','cancelled')),created_at timestamptz not null default now());
alter table public.services enable row level security;
alter table public.service_requests enable row level security;
revoke all on public.services,public.service_requests from public,anon,authenticated;
grant select on public.services to anon,authenticated;
grant insert,update on public.services to authenticated;
grant select on public.service_requests to authenticated;
grant insert(service_id,user_id,message) on public.service_requests to authenticated;
grant update(status) on public.service_requests to authenticated;
create policy services_public on public.services for select to anon,authenticated using(published);
create policy services_editor on public.services for all to authenticated using(exists(select 1 from public.cms_editors where user_id=(select auth.uid()))) with check(exists(select 1 from public.cms_editors where user_id=(select auth.uid())));
create policy requests_self on public.service_requests for select to authenticated using(user_id=(select auth.uid()));
create policy requests_editor_read on public.service_requests for select to authenticated using(exists(select 1 from public.cms_editors where user_id=(select auth.uid())));
create policy requests_editor_update on public.service_requests for update to authenticated using(exists(select 1 from public.cms_editors where user_id=(select auth.uid()))) with check(exists(select 1 from public.cms_editors where user_id=(select auth.uid())));
-- Request insertion remains denied until eligibility, rate limiting and consent are implemented.
commit;