-- Soci del club (tesserati, dirigenti, collaboratori): accesso gratuito a Treputium (Academy, Fantasy, Turbo, Community) e progressi Academy salvati sull'account.
-- Eseguire dopo roles_privacy.sql (usa public.has_role) e, se presente, dopo treputium_access.sql. Si può rieseguire senza danni.
begin;

create table if not exists public.club_members(
  id uuid primary key default gen_random_uuid(),
  email text not null check(char_length(email) between 5 and 160 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and email = lower(btrim(email))),
  full_name text not null check(char_length(btrim(full_name)) between 2 and 100),
  season text not null check(season ~ '^[0-9]{4}-[0-9]{2}$'),
  valid_until date not null,
  member_type text not null default 'tesserato' check(member_type in ('tesserato','dirigente','collaboratore')),
  note text check(note is null or char_length(note) <= 300),
  created_by uuid,
  created_at timestamptz not null default now(),
  unique(email)
);
-- Per chi ha già eseguito la versione precedente
alter table public.club_members add column if not exists member_type text not null default 'tesserato' check(member_type in ('tesserato','dirigente','collaboratore'));
create index if not exists club_members_until on public.club_members(valid_until);
alter table public.club_members enable row level security;
revoke all on public.club_members from anon, authenticated;
grant select, insert, update, delete on public.club_members to authenticated;
drop policy if exists cmb_all on public.club_members;
create policy cmb_all on public.club_members for all to authenticated
  using (public.has_role(array['owner','editor'])) with check (public.has_role(array['owner','editor']));

create or replace function public.cmb_stamp() returns trigger language plpgsql security definer set search_path=public as $$
begin
  new.email := lower(btrim(new.email));
  if tg_op='INSERT' then new.created_by := auth.uid(); end if;
  return new;
end $$;
drop trigger if exists cmb_stamp on public.club_members;
create trigger cmb_stamp before insert or update on public.club_members for each row execute function public.cmb_stamp();

-- Vero se l'utente indicato (con email confermata) è un tesserato in corso di validità.
create or replace function public.is_tesserato_user(p_user uuid) returns boolean
language sql stable security definer set search_path=public, auth as $$
  select exists(
    select 1 from auth.users u join public.club_members m on m.email = lower(u.email)
    where u.id = p_user and u.email_confirmed_at is not null and m.valid_until >= (now() at time zone 'Europe/Rome')::date);
$$;
revoke all on function public.is_tesserato_user(uuid) from public, anon;
grant execute on function public.is_tesserato_user(uuid) to authenticated, service_role;

-- Stato del tesseramento per l'utente collegato (nessun parametro: non si possono interrogare altri).
create or replace function public.my_membership() returns jsonb
language sql stable security definer set search_path=public, auth as $$
  select coalesce((
    select jsonb_build_object('tesserato', true, 'member_type', m.member_type, 'season', m.season, 'valid_until', m.valid_until)
    from auth.users u join public.club_members m on m.email = lower(u.email)
    where u.id = auth.uid() and u.email_confirmed_at is not null and m.valid_until >= (now() at time zone 'Europe/Rome')::date
    limit 1), jsonb_build_object('tesserato', false));
$$;
revoke all on function public.my_membership() from public, anon;
grant execute on function public.my_membership() to authenticated;

-- Progressi Academy salvati sull'account, solo per i tesserati (un record per utente, max 20 KB).
create table if not exists public.academy_progress(
  user_id uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null check(octet_length(data::text) <= 20000),
  updated_at timestamptz not null default now()
);
alter table public.academy_progress enable row level security;
revoke all on public.academy_progress from anon, authenticated;
grant select, insert, update, delete on public.academy_progress to authenticated;
drop policy if exists ap_own on public.academy_progress;
create policy ap_own on public.academy_progress for all to authenticated
  using (user_id = auth.uid() and public.is_tesserato_user(auth.uid()))
  with check (user_id = auth.uid() and public.is_tesserato_user(auth.uid()));

-- Treputium: i tesserati hanno tutte le categorie senza limite mensile (solo se lo schema treputium esiste).
do $do$
begin
  if exists(select 1 from pg_namespace where nspname='treputium') and exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='treputium' and p.proname='has_entitlement') then
    execute $f$
      create or replace function treputium.has_entitlement(p_user uuid,p_category text) returns boolean language sql stable security definer set search_path=pg_catalog as $b$
        select p_category in ('fantasy','turbo','academy','community') and (
          public.is_tesserato_user(p_user) or exists(
            select 1 from public.memberships m join public.membership_plans p on p.id=m.plan_id
            where m.user_id=p_user and m.status='active' and m.period_end>now()
            and p.slug in ('treputium-'||p_category||'-month','treputium-'||p_category||'-year','treputium-all-access-month','treputium-all-access-year')));
      $b$
    $f$;
  end if;
end
$do$;
commit;
