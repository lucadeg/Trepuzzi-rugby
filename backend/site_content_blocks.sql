-- Testi/immagini del sito e override del catalogo shop, modificabili dall'admin.
-- Eseguire dopo cms_editor_permissions.sql e site_content.sql.
begin;
create table if not exists public.site_content(
  key text primary key check(key ~ '^[a-z0-9._-]{3,80}$'),
  value text not null check(char_length(value)<=4000),
  updated_at timestamptz not null default now()
);
create table if not exists public.shop_overrides(
  product_id text primary key check(product_id ~ '^[a-z0-9-]{2,80}$'),
  name text check(name is null or char_length(name) between 1 and 120),
  description text check(description is null or char_length(description)<=500),
  price_cents int check(price_cents is null or price_cents between 0 and 1000000),
  photo_url text check(photo_url is null or photo_url ~ '^https://'),
  hidden boolean not null default false,
  updated_at timestamptz not null default now()
);
do $$ declare t text; begin foreach t in array array['site_content','shop_overrides'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from anon, authenticated',t);
  execute format('grant select on public.%I to anon, authenticated',t);
  execute format('grant insert, update, delete on public.%I to authenticated',t);
  execute format('create policy public_read on public.%I for select to anon, authenticated using (true)',t);
  execute format('create policy editor_ins on public.%I for insert to authenticated with check (exists(select 1 from public.cms_editors where user_id=(select auth.uid())))',t);
  execute format('create policy editor_upd on public.%I for update to authenticated using (exists(select 1 from public.cms_editors where user_id=(select auth.uid()))) with check (exists(select 1 from public.cms_editors where user_id=(select auth.uid())))',t);
  execute format('create policy editor_del on public.%I for delete to authenticated using (exists(select 1 from public.cms_editors where user_id=(select auth.uid())))',t);
end loop; end $$;
commit;
