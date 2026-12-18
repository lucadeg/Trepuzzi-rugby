-- Modulo contatti del sito: messaggi dei visitatori, letti dall'admin (titolare ed editor).
-- Eseguire dopo roles_privacy.sql (usa public.has_role). Si può rieseguire senza danni.
begin;
create table if not exists public.contact_messages(
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name text not null check(char_length(btrim(name)) between 2 and 80),
  email text not null check(char_length(email) between 5 and 160 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  topic text not null check(topic in ('info','squadre','shop','sponsor','stampa','altro')),
  message text not null check(char_length(btrim(message)) between 10 and 1500),
  consent_version text not null,
  status text not null default 'new' check(status in ('new','handled')),
  handled_by uuid,
  handled_at timestamptz
);
create index if not exists contact_messages_created on public.contact_messages(status,created_at desc);
alter table public.contact_messages enable row level security;
revoke all on public.contact_messages from anon, authenticated;
grant select, update(status), delete on public.contact_messages to authenticated;
drop policy if exists cm_read on public.contact_messages;
drop policy if exists cm_update on public.contact_messages;
drop policy if exists cm_delete on public.contact_messages;
create policy cm_read on public.contact_messages for select to authenticated using (public.has_role(array['owner','editor']));
create policy cm_update on public.contact_messages for update to authenticated using (public.has_role(array['owner','editor'])) with check (public.has_role(array['owner','editor']));
create policy cm_delete on public.contact_messages for delete to authenticated using (public.has_role(array['owner','editor']));

create or replace function public.cm_stamp() returns trigger language plpgsql security definer set search_path=public as $$
begin
  if new.status='handled' and old.status<>'handled' then new.handled_by:=auth.uid(); new.handled_at:=now();
  elsif new.status='new' then new.handled_by:=null; new.handled_at:=null; end if;
  return new;
end $$;
drop trigger if exists cm_stamp on public.contact_messages;
create trigger cm_stamp before update on public.contact_messages for each row execute function public.cm_stamp();

-- Invio dal sito pubblico: limiti per email (5/ora) e totali (200/ora).
create or replace function public.contact_send(p_name text, p_email text, p_topic text, p_message text)
returns void language plpgsql security definer set search_path=public as $$
declare e text:=lower(btrim(coalesce(p_email,'')));
begin
  if (select count(*) from public.contact_messages where created_at>now()-interval '1 hour')>=200 then raise exception 'rate_limited' using errcode='54000'; end if;
  if (select count(*) from public.contact_messages where lower(email)=e and created_at>now()-interval '1 hour')>=5 then raise exception 'rate_limited' using errcode='54000'; end if;
  insert into public.contact_messages(name,email,topic,message,consent_version) values(btrim(coalesce(p_name,'')),e,coalesce(p_topic,''),btrim(coalesce(p_message,'')),'2026-12-v1');
end $$;
revoke all on function public.contact_send(text,text,text,text) from public;
grant execute on function public.contact_send(text,text,text,text) to anon, authenticated;
commit;
