-- Tabella registrazioni membri Trepuzzi Rugby (adulti e minori con consenso genitoriale)
-- Applicare su Supabase SQL Editor con privilegi amministrativi.
-- Nessun dato di minori è pubblico.

create table if not exists public.member_registrations (
  user_id uuid primary key references auth.users(id) on delete cascade,
  first_name text not null,
  last_name text not null,
  username text not null unique check (username ~ '^[A-Za-z0-9._-]{3,24}$'),
  email text not null,
  phone text not null,
  city text not null,
  age integer not null check (age between 5 and 100),
  is_minor boolean generated always as (age < 18) stored,
  team text,
  card_number text,
  guardian_name text,
  guardian_contact text,
  guardian_consent_path text,
  guardian_verified boolean not null default false,
  terms_accepted_at timestamptz not null,
  privacy_accepted_at timestamptz not null,
  created_at timestamptz not null default now(),
  constraint minor_requires_guardian check (
    age >= 18 or (guardian_name is not null and guardian_contact is not null)
  )
);

alter table public.member_registrations enable row level security;

drop policy if exists "users_read_own_registration" on public.member_registrations;
create policy "users_read_own_registration"
  on public.member_registrations for select
  using (auth.uid() = user_id);

drop policy if exists "users_insert_own_registration" on public.member_registrations;
create policy "users_insert_own_registration"
  on public.member_registrations for insert
  with check (auth.uid() = user_id);

-- Bucket Storage privato per autorizzazioni firmate dei genitori:
--   Nome bucket: parental-consents (Public = OFF)
--   Policy upload: auth.uid()::text = (storage.foldername(name))[1]
--   Policy lettura: solo l'utente stesso e il ruolo admin/staff del club.
