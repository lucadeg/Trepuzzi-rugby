-- Newsletter: iscrizione con consenso registrato e disiscrizione con link personale.
-- Eseguire dopo roles_privacy.sql (usa public.has_role). Una sola volta.
-- Il sito pubblico non legge mai la tabella: iscrizione e disiscrizione passano da due funzioni.
begin;
create table if not exists public.newsletter_subscribers(
  id uuid primary key default gen_random_uuid(),
  email text not null check(char_length(email) between 5 and 160 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  token uuid not null default gen_random_uuid() unique,
  source text check(source is null or char_length(source)<=40),
  consent_version text not null,
  consented_at timestamptz not null default now(),
  unsubscribed_at timestamptz
);
create unique index if not exists newsletter_email_key on public.newsletter_subscribers(lower(email));
alter table public.newsletter_subscribers enable row level security;
revoke all on public.newsletter_subscribers from anon, authenticated;
grant select, delete on public.newsletter_subscribers to authenticated;
drop policy if exists nl_read on public.newsletter_subscribers;
drop policy if exists nl_delete on public.newsletter_subscribers;
create policy nl_read on public.newsletter_subscribers for select to authenticated using (public.has_role(array['owner','editor']));
create policy nl_delete on public.newsletter_subscribers for delete to authenticated using (public.has_role(array['owner','editor']));

-- Iscrizione: risponde sempre allo stesso modo (nessuna enumerazione degli indirizzi). Un indirizzo già presente,
-- anche se disiscritto, non viene riattivato: serve una richiesta al club (evita iscrizioni forzate da terzi).
create or replace function public.newsletter_subscribe(p_email text, p_source text default null)
returns void language plpgsql security definer set search_path=public as $$
declare e text:=lower(btrim(coalesce(p_email,'')));
begin
  if e !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(e) not between 5 and 160 then raise exception 'email' using errcode='22023'; end if;
  if (select count(*) from public.newsletter_subscribers where consented_at>now()-interval '1 hour')>=300 then raise exception 'rate_limited' using errcode='54000'; end if;
  insert into public.newsletter_subscribers(email,source,consent_version) values(e,left(p_source,40),'2026-12-v1') on conflict do nothing;
end $$;
revoke all on function public.newsletter_subscribe(text,text) from public;
grant execute on function public.newsletter_subscribe(text,text) to anon, authenticated;

create or replace function public.newsletter_unsubscribe(p_token uuid)
returns boolean language plpgsql security definer set search_path=public as $$
declare n int;
begin
  update public.newsletter_subscribers set unsubscribed_at=now() where token=p_token and unsubscribed_at is null;
  get diagnostics n=row_count;
  return n>0;
end $$;
revoke all on function public.newsletter_unsubscribe(uuid) from public;
grant execute on function public.newsletter_unsubscribe(uuid) to anon, authenticated;
commit;
