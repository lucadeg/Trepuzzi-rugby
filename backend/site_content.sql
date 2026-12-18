-- Contenuti modificabili dall'area amministrativa: slideshow Senior XV e media del sito.
-- Eseguire una volta nel SQL editor di Supabase. Richiede public.cms_editors (cms_editor_permissions.sql).
begin;
create table if not exists public.senior_slideshow(
  slug text primary key check(slug ~ '^[a-z0-9-]{2,80}$'),
  name text not null check(char_length(trim(name)) between 1 and 80),
  shirt_number int check(shirt_number between 1 and 99),
  nickname text check(nickname is null or char_length(nickname)<=40),
  photo_url text check(photo_url is null or photo_url ~ '^https://'),
  has_page boolean not null default false,
  position int not null default 0,
  visible boolean not null default true,
  updated_at timestamptz not null default now()
);
alter table public.senior_slideshow enable row level security;
revoke all on public.senior_slideshow from anon, authenticated;
grant select on public.senior_slideshow to anon, authenticated;
grant insert, update, delete on public.senior_slideshow to authenticated;
create policy senior_public_read on public.senior_slideshow for select to anon, authenticated using (visible);
create policy senior_editor_read on public.senior_slideshow for select to authenticated using (exists(select 1 from public.cms_editors where user_id=(select auth.uid())));
create policy senior_editor_ins on public.senior_slideshow for insert to authenticated with check (exists(select 1 from public.cms_editors where user_id=(select auth.uid())));
create policy senior_editor_upd on public.senior_slideshow for update to authenticated using (exists(select 1 from public.cms_editors where user_id=(select auth.uid()))) with check (exists(select 1 from public.cms_editors where user_id=(select auth.uid())));
create policy senior_editor_del on public.senior_slideshow for delete to authenticated using (exists(select 1 from public.cms_editors where user_id=(select auth.uid())));

-- Immagini caricate dagli editor: lettura pubblica, scrittura solo editor.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('site-media','site-media',true,5242880,array['image/jpeg','image/png','image/webp'])
on conflict(id) do nothing;
create policy site_media_editor_write on storage.objects for insert to authenticated with check (bucket_id='site-media' and exists(select 1 from public.cms_editors where user_id=(select auth.uid())));
create policy site_media_editor_update on storage.objects for update to authenticated using (bucket_id='site-media' and exists(select 1 from public.cms_editors where user_id=(select auth.uid())));
create policy site_media_editor_delete on storage.objects for delete to authenticated using (bucket_id='site-media' and exists(select 1 from public.cms_editors where user_id=(select auth.uid())));

-- Popolamento iniziale dei tre soprannomi già pubblicati (gli altri giocatori si aggiungono dall'admin).
insert into public.senior_slideshow(slug,name,nickname,has_page,position) values
('antonio-nestola','Antonio Nestola','Antonio Nespola',true,10),
('samuele-spedicato','Samuele Spedicato','Pasolino',true,20),
('luca-de-gregorio','Luca De Gregorio','Gioele',true,30)
on conflict(slug) do nothing;
commit;
