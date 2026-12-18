-- Ruoli del personale, registro attività e richieste privacy (GDPR).
-- Eseguire dopo cms_editor_permissions.sql, site_content.sql, site_content_blocks.sql, admin_analytics.sql.
begin;
create table if not exists public.staff_roles(
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check(role in ('owner','editor','finance','analyst')),
  created_at timestamptz not null default now(),
  created_by uuid
);
alter table public.staff_roles enable row level security;
revoke all on public.staff_roles from anon, authenticated;

create or replace function public.has_role(roles text[]) returns boolean
language sql stable security definer set search_path=public as $$
  select exists(select 1 from public.staff_roles where user_id=auth.uid() and role=any(roles))
$$;
revoke all on function public.has_role(text[]) from public, anon;
grant execute on function public.has_role(text[]) to authenticated;

-- Chi è già editor mantiene pieni poteri (owner). Poi i ruoli si gestiscono dall'admin.
insert into public.staff_roles(user_id,role) select user_id,'owner' from public.cms_editors on conflict do nothing;

-- Owner ed editor restano sincronizzati con cms_editors (usata dalle tabelle contenuti già esistenti).
create or replace function public.sync_cms_editors() returns trigger language plpgsql security definer set search_path=public as $$
begin
  if tg_op='DELETE' then delete from public.cms_editors where user_id=old.user_id; return old; end if;
  if new.role in ('owner','editor') then insert into public.cms_editors(user_id) values(new.user_id) on conflict do nothing;
  else delete from public.cms_editors where user_id=new.user_id; end if;
  return new;
end $$;
drop trigger if exists staff_roles_sync on public.staff_roles;
create trigger staff_roles_sync after insert or update or delete on public.staff_roles for each row execute function public.sync_cms_editors();

create policy staff_self_or_owner on public.staff_roles for select to authenticated using (user_id=(select auth.uid()) or public.has_role(array['owner']));
grant select on public.staff_roles to authenticated;

create or replace function public.admin_my_role() returns text language sql stable security definer set search_path=public as $$
  select role from public.staff_roles where user_id=auth.uid()
$$;
revoke all on function public.admin_my_role() from public, anon;
grant execute on function public.admin_my_role() to authenticated;

create or replace function public.admin_staff_list() returns table(user_id uuid,email text,role text,created_at timestamptz)
language plpgsql security definer set search_path=public,auth as $$
begin
  if not public.has_role(array['owner']) then raise exception 'forbidden' using errcode='42501'; end if;
  return query select s.user_id,u.email::text,s.role,s.created_at from public.staff_roles s join auth.users u on u.id=s.user_id order by s.created_at;
end $$;
revoke all on function public.admin_staff_list() from public, anon;
grant execute on function public.admin_staff_list() to authenticated;

-- p_role null = rimuove l'accesso. L'ultimo owner non può essere tolto né declassato.
create or replace function public.admin_staff_set(p_email text, p_role text) returns void
language plpgsql security definer set search_path=public,auth as $$
declare uid uuid; cur text;
begin
  if not public.has_role(array['owner']) then raise exception 'forbidden' using errcode='42501'; end if;
  if p_role is not null and p_role not in ('owner','editor','finance','analyst') then raise exception 'bad role' using errcode='22023'; end if;
  select id into uid from auth.users where lower(email)=lower(trim(p_email));
  if uid is null then raise exception 'user not found' using errcode='P0002'; end if;
  select role into cur from public.staff_roles where user_id=uid;
  if cur='owner' and (p_role is distinct from 'owner') and (select count(*) from public.staff_roles where role='owner')<=1 then
    raise exception 'last owner' using errcode='22023'; end if;
  if p_role is null then delete from public.staff_roles where user_id=uid;
  else insert into public.staff_roles(user_id,role,created_by) values(uid,p_role,auth.uid()) on conflict(user_id) do update set role=excluded.role; end if;
end $$;
revoke all on function public.admin_staff_set(text,text) from public, anon;
grant execute on function public.admin_staff_set(text,text) to authenticated;

-- Permessi per ruolo sulle tabelle di contenuto/analytics (sostituiscono le policy "tutti gli editor").
do $$ declare r record; begin
  for r in select schemaname,tablename,policyname from pg_policies where (schemaname='public' and tablename in ('page_views','sales','offers','site_content','shop_overrides','senior_slideshow') and policyname ~ '(editor_|senior_editor_)') or (schemaname='storage' and tablename='objects' and policyname like 'site_media_editor_%') loop
    execute format('drop policy %I on %I.%I',r.policyname,r.schemaname,r.tablename);
  end loop;
end $$;
create policy views_read on public.page_views for select to authenticated using (public.has_role(array['owner','analyst','finance']));
create policy sales_read on public.sales for select to authenticated using (public.has_role(array['owner','analyst','finance']));
create policy sales_write_i on public.sales for insert to authenticated with check (public.has_role(array['owner','finance']));
create policy sales_write_u on public.sales for update to authenticated using (public.has_role(array['owner','finance'])) with check (public.has_role(array['owner','finance']));
create policy sales_write_d on public.sales for delete to authenticated using (public.has_role(array['owner','finance']));
create policy offers_read on public.offers for select to authenticated using (public.has_role(array['owner','finance','editor','analyst']));
create policy offers_write_i on public.offers for insert to authenticated with check (public.has_role(array['owner','finance']));
create policy offers_write_u on public.offers for update to authenticated using (public.has_role(array['owner','finance'])) with check (public.has_role(array['owner','finance']));
create policy offers_write_d on public.offers for delete to authenticated using (public.has_role(array['owner','finance']));
do $$ declare t text; begin foreach t in array array['site_content','shop_overrides','senior_slideshow'] loop
  execute format('create policy content_write_i on public.%I for insert to authenticated with check (public.has_role(array[''owner'',''editor'']))',t);
  execute format('create policy content_write_u on public.%I for update to authenticated using (public.has_role(array[''owner'',''editor''])) with check (public.has_role(array[''owner'',''editor'']))',t);
  execute format('create policy content_write_d on public.%I for delete to authenticated using (public.has_role(array[''owner'',''editor'']))',t);
end loop; end $$;
create policy senior_editor_read on public.senior_slideshow for select to authenticated using (public.has_role(array['owner','editor']));
create policy site_media_editor_write on storage.objects for insert to authenticated with check (bucket_id='site-media' and public.has_role(array['owner','editor']));
create policy site_media_editor_update on storage.objects for update to authenticated using (bucket_id='site-media' and public.has_role(array['owner','editor']));
create policy site_media_editor_delete on storage.objects for delete to authenticated using (bucket_id='site-media' and public.has_role(array['owner','editor']));

-- La dashboard è visibile a owner, analyst e finance.
do $$ declare src text; begin
  select pg_get_functiondef('public.admin_dashboard(date,date)'::regprocedure) into src;
  src:=replace(src,'if not exists(select 1 from public.cms_editors where user_id=auth.uid()) then','if not public.has_role(array[''owner'',''analyst'',''finance'']) then');
  execute src;
end $$;

-- Registro attività (non modificabile da nessun ruolo, leggibile solo dagli owner).
create table if not exists public.audit_log(
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  user_id uuid,
  table_name text not null,
  op text not null,
  row_key text,
  detail jsonb
);
alter table public.audit_log enable row level security;
revoke all on public.audit_log from anon, authenticated;
grant select on public.audit_log to authenticated;
create policy audit_owner_read on public.audit_log for select to authenticated using (public.has_role(array['owner']));
create or replace function public.log_change() returns trigger language plpgsql security definer set search_path=public as $$
declare k text:=tg_argv[0]; r jsonb:=case when tg_op='DELETE' then to_jsonb(old) else to_jsonb(new) end;
begin
  insert into public.audit_log(user_id,table_name,op,row_key,detail) values(auth.uid(),tg_table_name,tg_op,r->>k,
    case when tg_op='UPDATE' then jsonb_build_object('before',to_jsonb(old)-'updated_at','after',to_jsonb(new)-'updated_at') else r end);
  return null;
end $$;
do $$ declare x text[]; begin foreach x slice 1 in array array[array['sales','id'],array['offers','slug'],array['site_content','key'],array['shop_overrides','product_id'],array['senior_slideshow','slug'],array['staff_roles','user_id']] loop
  execute format('drop trigger if exists audit_%1$s on public.%1$I',x[1]);
  execute format('create trigger audit_%1$s after insert or update or delete on public.%1$I for each row execute function public.log_change(%2$L)',x[1],x[2]);
end loop; end $$;

-- Richieste privacy degli interessati (accesso, cancellazione, rettifica, portabilità, opposizione).
create table if not exists public.data_requests(
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  email text not null check(char_length(email) between 5 and 160 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  kind text not null check(kind in ('access','erasure','rectification','export','objection','other')),
  message text check(message is null or char_length(message)<=1000),
  status text not null default 'open' check(status in ('open','in_progress','done','rejected')),
  handled_by uuid,
  handled_at timestamptz,
  note text check(note is null or char_length(note)<=1000)
);
alter table public.data_requests enable row level security;
revoke all on public.data_requests from anon, authenticated;
grant insert on public.data_requests to anon, authenticated;
grant select, update on public.data_requests to authenticated;
create policy dr_public_insert on public.data_requests for insert to anon, authenticated with check (status='open' and handled_by is null and handled_at is null and note is null);
create policy dr_owner_read on public.data_requests for select to authenticated using (public.has_role(array['owner']));
create policy dr_owner_update on public.data_requests for update to authenticated using (public.has_role(array['owner'])) with check (public.has_role(array['owner']));
create or replace function public.dr_stamp() returns trigger language plpgsql security definer set search_path=public as $$
begin if new.status is distinct from old.status then new.handled_by:=auth.uid(); new.handled_at:=now(); end if; return new; end $$;
drop trigger if exists dr_stamp on public.data_requests;
create trigger dr_stamp before update on public.data_requests for each row execute function public.dr_stamp();
create trigger audit_data_requests after update on public.data_requests for each row execute function public.log_change('id');
commit;
