begin;
create table public.fantasy_card_consumptions(
 inventory_id uuid primary key references public.fantasy_card_inventory(id),
 activation_model text not null check(activation_model in ('legacy','tournament')),
 activation_id uuid not null unique,
 consumed_at timestamptz not null default clock_timestamp()
);
alter table public.fantasy_card_consumptions enable row level security;
revoke all on public.fantasy_card_consumptions from public,anon,authenticated,service_role;
-- Abort migration if historic inventory was consumed twice.
insert into public.fantasy_card_consumptions(inventory_id,activation_model,activation_id)
select inventory_id,'legacy',id from public.fantasy_card_activations
union all select inventory_id,'tournament',id from public.fantasy_tournament_card_activations;
create function fantasy_private.reserve_card_consumption() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.fantasy_card_consumptions(inventory_id,activation_model,activation_id)
 values(new.inventory_id,case TG_TABLE_NAME when 'fantasy_card_activations' then 'legacy' when 'fantasy_tournament_card_activations' then 'tournament' end,new.id);
 return new;
exception when unique_violation then raise exception 'CARD_ALREADY_USED' using errcode='23505';
end;$$;
revoke all on function fantasy_private.reserve_card_consumption() from public,anon,authenticated,service_role;
create trigger reserve_legacy_card before insert on public.fantasy_card_activations for each row execute function fantasy_private.reserve_card_consumption();
create trigger reserve_tournament_card before insert on public.fantasy_tournament_card_activations for each row execute function fantasy_private.reserve_card_consumption();
-- Consumption is permanent even if an activation is subsequently removed.
commit;