-- Pagamenti online: ordini e collegamento al registro vendite. Scritture solo dalle Edge Function (service role).
-- Eseguire dopo roles_privacy.sql.
begin;
create table if not exists public.shop_orders(
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  status text not null default 'pending' check(status in ('pending','paid','refunded','expired')),
  email text check(email is null or char_length(email)<=160),
  items jsonb not null check(jsonb_typeof(items)='array'),
  total_cents int not null check(total_cents between 50 and 500000),
  currency text not null default 'EUR' check(currency='EUR'),
  provider_session_id text unique,
  provider_payment_id text,
  paid_at timestamptz
);
create index if not exists shop_orders_status_created on public.shop_orders(status,created_at);
create index if not exists shop_orders_payment on public.shop_orders(provider_payment_id);
alter table public.shop_orders enable row level security;
revoke all on public.shop_orders from anon, authenticated;
grant select on public.shop_orders to authenticated;
drop policy if exists shop_orders_read on public.shop_orders;
create policy shop_orders_read on public.shop_orders for select to authenticated using (public.has_role(array['owner','finance','analyst']));
-- Idempotenza: ogni evento del provider genera al massimo una riga di vendita.
alter table public.sales add column if not exists provider_ref text;
do $$ begin if not exists(select 1 from pg_constraint where conname='sales_provider_ref_key') then alter table public.sales add constraint sales_provider_ref_key unique(provider_ref); end if; end $$;
drop trigger if exists audit_shop_orders on public.shop_orders;
create trigger audit_shop_orders after update on public.shop_orders for each row execute function public.log_change('id');
-- L'interruttore dei pagamenti online (site_content 'shop.checkout') lo può cambiare solo il titolare.
drop policy if exists content_write_i on public.site_content;
drop policy if exists content_write_u on public.site_content;
create policy content_write_i on public.site_content for insert to authenticated with check (public.has_role(array['owner']) or (public.has_role(array['editor']) and key<>'shop.checkout'));
create policy content_write_u on public.site_content for update to authenticated using (public.has_role(array['owner']) or (public.has_role(array['editor']) and key<>'shop.checkout')) with check (public.has_role(array['owner']) or (public.has_role(array['editor']) and key<>'shop.checkout'));
drop policy if exists content_write_d on public.site_content;
create policy content_write_d on public.site_content for delete to authenticated using (public.has_role(array['owner']) or (public.has_role(array['editor']) and key<>'shop.checkout'));
commit;
