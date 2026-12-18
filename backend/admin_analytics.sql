-- Analytics, registro vendite/IVA e offerte/pacchetti per l'area admin.
-- Eseguire dopo cms_editor_permissions.sql, community_memberships.sql (articles/memberships devono esistere).
begin;
create table if not exists public.page_views(
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  session_id text not null check(session_id ~ '^[a-z0-9]{8,40}$'),
  path text not null check(path ~ '^/[A-Za-z0-9/_.~%-]{0,200}$'),
  referrer_host text check(referrer_host is null or char_length(referrer_host)<=100),
  device text check(device in ('mobile','tablet','desktop'))
);
create index if not exists page_views_created on public.page_views(created_at);
create table if not exists public.sales(
  id uuid primary key default gen_random_uuid(),
  sold_at timestamptz not null default now(),
  kind text not null check(kind in ('product','service','membership','renewal','package','other')),
  item text not null check(char_length(trim(item)) between 1 and 120),
  qty int not null default 1 check(qty between 1 and 10000),
  net_cents int not null check(net_cents between -10000000 and 10000000),
  vat_rate numeric(4,2) not null default 22 check(vat_rate between 0 and 30),
  channel text check(channel is null or char_length(channel)<=40),
  note text check(note is null or char_length(note)<=300),
  created_by uuid default auth.uid()
);
create index if not exists sales_sold_at on public.sales(sold_at);
create table if not exists public.offers(
  id uuid primary key default gen_random_uuid(),
  slug text unique not null check(slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  kind text not null check(kind in ('service','package','offer')),
  name text not null check(char_length(trim(name)) between 1 and 120),
  description text check(description is null or char_length(description)<=600),
  price_cents int not null check(price_cents between 0 and 10000000),
  vat_rate numeric(4,2) not null default 22 check(vat_rate between 0 and 30),
  starts_on date,
  ends_on date,
  active boolean not null default true,
  updated_at timestamptz not null default now(),
  check(ends_on is null or starts_on is null or ends_on>=starts_on)
);
do $$ declare t text; begin foreach t in array array['page_views','sales','offers'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from anon, authenticated',t);
  execute format('create policy editor_read on public.%I for select to authenticated using (exists(select 1 from public.cms_editors where user_id=(select auth.uid())))',t);
  execute format('grant select on public.%I to authenticated',t);
end loop;
foreach t in array array['sales','offers'] loop
  execute format('grant insert, update, delete on public.%I to authenticated',t);
  execute format('create policy editor_ins on public.%I for insert to authenticated with check (exists(select 1 from public.cms_editors where user_id=(select auth.uid())))',t);
  execute format('create policy editor_upd on public.%I for update to authenticated using (exists(select 1 from public.cms_editors where user_id=(select auth.uid()))) with check (exists(select 1 from public.cms_editors where user_id=(select auth.uid())))',t);
  execute format('create policy editor_del on public.%I for delete to authenticated using (exists(select 1 from public.cms_editors where user_id=(select auth.uid())))',t);
end loop; end $$;
-- Il pubblico può solo inserire visite anonime (nessun IP, nessun cookie, nessun dato personale).
grant insert on public.page_views to anon, authenticated;
create policy views_public_insert on public.page_views for insert to anon, authenticated with check (true);
-- Offerte attive e nel periodo di validità visibili a tutti.
grant select on public.offers to anon;
create policy offers_public on public.offers for select to anon using (active and (starts_on is null or starts_on<=current_date) and (ends_on is null or ends_on>=current_date));

create or replace function public.admin_dashboard(p_from date, p_to date) returns jsonb
language plpgsql security definer set search_path=public,auth as $$
declare r jsonb;
begin
  if not exists(select 1 from public.cms_editors where user_id=auth.uid()) then raise exception 'forbidden' using errcode='42501'; end if;
  if p_to<p_from or p_to-p_from>366 then raise exception 'bad range' using errcode='22023'; end if;
  r:=jsonb_build_object(
    'range',jsonb_build_array(p_from,p_to),
    'visits_by_day',(select coalesce(jsonb_agg(jsonb_build_object('day',d,'views',v,'visitors',u) order by d),'[]'::jsonb) from (select created_at::date d,count(*) v,count(distinct session_id) u from public.page_views where created_at::date between p_from and p_to group by 1) x),
    'visits_total',(select jsonb_build_object('views',count(*),'visitors',count(distinct session_id)) from public.page_views where created_at::date between p_from and p_to),
    'top_pages',(select coalesce(jsonb_agg(jsonb_build_object('path',path,'views',v) order by v desc),'[]'::jsonb) from (select path,count(*) v from public.page_views where created_at::date between p_from and p_to group by 1 order by 2 desc limit 10) x),
    'referrers',(select coalesce(jsonb_agg(jsonb_build_object('host',h,'views',v) order by v desc),'[]'::jsonb) from (select coalesce(referrer_host,'(diretto)') h,count(*) v from public.page_views where created_at::date between p_from and p_to group by 1 order by 2 desc limit 10) x),
    'devices',(select coalesce(jsonb_agg(jsonb_build_object('device',coalesce(device,'n/d'),'views',v)),'[]'::jsonb) from (select device,count(*) v from public.page_views where created_at::date between p_from and p_to group by 1) x),
    'signups_by_day',(select coalesce(jsonb_agg(jsonb_build_object('day',d,'n',n) order by d),'[]'::jsonb) from (select created_at::date d,count(*) n from auth.users where created_at::date between p_from and p_to group by 1) x),
    'signups_total',(select count(*) from auth.users),
    'memberships_by_status',(select coalesce(jsonb_agg(jsonb_build_object('status',status,'n',n)),'[]'::jsonb) from (select status,count(*) n from public.memberships group by 1) x),
    'memberships_new',(select coalesce(jsonb_agg(jsonb_build_object('plan',p.name,'n',n)),'[]'::jsonb) from (select plan_id,count(*) n from public.memberships where created_at::date between p_from and p_to group by 1) m join public.membership_plans p on p.id=m.plan_id),
    'memberships_expiring_30d',(select count(*) from public.memberships where status='active' and period_end between now() and now()+interval '30 days'),
    'sales_by_kind',(select coalesce(jsonb_agg(jsonb_build_object('kind',kind,'n',n,'net',net,'vat',vat,'gross',net+vat) order by kind),'[]'::jsonb) from (select kind,sum(qty) n,sum(net_cents) net,sum(round(net_cents*vat_rate/100)) vat from public.sales where sold_at::date between p_from and p_to group by 1) x),
    'sales_by_day',(select coalesce(jsonb_agg(jsonb_build_object('day',d,'gross',g) order by d),'[]'::jsonb) from (select sold_at::date d,sum(net_cents+round(net_cents*vat_rate/100)) g from public.sales where sold_at::date between p_from and p_to group by 1) x),
    'vat_by_rate',(select coalesce(jsonb_agg(jsonb_build_object('rate',vat_rate,'net',net,'vat',vat) order by vat_rate),'[]'::jsonb) from (select vat_rate,sum(net_cents) net,sum(round(net_cents*vat_rate/100)) vat from public.sales where sold_at::date between p_from and p_to group by 1) x),
    'top_items',(select coalesce(jsonb_agg(jsonb_build_object('item',item,'n',n,'gross',g) order by g desc),'[]'::jsonb) from (select item,sum(qty) n,sum(net_cents+round(net_cents*vat_rate/100)) g from public.sales where sold_at::date between p_from and p_to group by 1 order by 3 desc limit 10) x),
    'articles_published',(select coalesce(jsonb_agg(jsonb_build_object('month',m,'n',n) order by m),'[]'::jsonb) from (select to_char(published_on,'YYYY-MM') m,count(*) n from public.articles where published and published_on between p_from and p_to group by 1) x),
    'articles_total',(select count(*) from public.articles where published),
    'events_upcoming',(select count(*) from public.events where published and starts_at>=now())
  );
  return r;
end $$;
revoke all on function public.admin_dashboard(date,date) from public, anon;
grant execute on function public.admin_dashboard(date,date) to authenticated;
commit;
