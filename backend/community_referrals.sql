begin;
create table public.referral_codes(id uuid primary key default gen_random_uuid(),owner_id uuid not null references auth.users(id),code uuid not null unique default gen_random_uuid(),active boolean not null default false,created_at timestamptz not null default now(),unique(owner_id));
create table public.referral_conversions(id uuid primary key default gen_random_uuid(),code_id uuid not null references public.referral_codes(id),referred_user_id uuid not null references auth.users(id),order_id uuid not null unique references public.orders(id),status text not null default 'pending' check(status in ('pending','verified','rejected','reversed')),created_at timestamptz not null default now(),unique(referred_user_id));
alter table public.referral_codes enable row level security;
alter table public.referral_conversions enable row level security;
revoke all on public.referral_codes,public.referral_conversions from public,anon,authenticated;
grant select(id,owner_id,code,active,created_at) on public.referral_codes to authenticated;
grant select(id,code_id,status,created_at) on public.referral_conversions to authenticated;
create policy codes_owner on public.referral_codes for select to authenticated using(owner_id=(select auth.uid()));
create policy conversions_owner on public.referral_conversions for select to authenticated using(exists(select 1 from public.referral_codes c where c.id=code_id and c.owner_id=(select auth.uid())));
create function public.check_referral_conversion() returns trigger language plpgsql set search_path='' as $$
begin
if not exists(select 1 from public.referral_codes c join public.orders o on o.id=new.order_id where c.id=new.code_id and c.active and c.owner_id<>new.referred_user_id and o.user_id=new.referred_user_id) then raise exception 'Invalid referral attribution'; end if;
return new;
end; $$;
revoke all on function public.check_referral_conversion() from public,anon,authenticated;
create trigger referral_attribution_guard before insert or update of code_id,referred_user_id,order_id on public.referral_conversions for each row execute function public.check_referral_conversion();
-- Conversion verification and rewards require a trusted payment event; no client writes.
commit;