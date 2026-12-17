begin;
create table public.fantasy_market_offers(
 tournament_id uuid not null references public.fantasy_tournaments(id),
 player_id uuid not null references public.sport_player_registry(id),
 price bigint not null check(price between 1 and 100000000),
 active boolean not null default false,
 primary key(tournament_id,player_id)
);
create table public.fantasy_roster_assets(
 tournament_id uuid not null,user_id uuid not null,player_id uuid not null,
 purchase_price bigint not null check(purchase_price>0),
 acquired_at timestamptz not null default now(),
 primary key(tournament_id,user_id,player_id),
 foreign key(tournament_id,user_id) references public.fantasy_tournament_members(tournament_id,user_id),
 foreign key(tournament_id,player_id) references public.fantasy_market_offers(tournament_id,player_id)
);
alter table public.fantasy_market_offers enable row level security;
alter table public.fantasy_roster_assets enable row level security;
revoke all on public.fantasy_market_offers,public.fantasy_roster_assets from public,anon,authenticated;
grant select on public.fantasy_market_offers,public.fantasy_roster_assets to authenticated;
create policy member_market on public.fantasy_market_offers for select to authenticated using(active and exists(select 1 from public.fantasy_tournament_members m where m.tournament_id=fantasy_market_offers.tournament_id and m.user_id=auth.uid()));
create policy own_roster_assets on public.fantasy_roster_assets for select to authenticated using(user_id=auth.uid());
create schema if not exists fantasy_private;
revoke all on schema fantasy_private from public,anon,authenticated;
create function fantasy_private.purchase_player(p_tournament uuid,p_user uuid,p_player uuid,p_event text) returns bigint language plpgsql security invoker set search_path='' as $$
declare v_price bigint;v_balance bigint;v_status text;v_existing bigint;
begin
 if p_event is null or length(p_event) not between 1 and 200 then raise exception 'INVALID_EVENT_KEY';end if;
 select status into v_status from public.fantasy_tournaments where id=p_tournament for share;
 if not found or v_status not in ('registration','active') then raise exception 'MARKET_CLOSED';end if;
 perform 1 from public.fantasy_tournament_members where tournament_id=p_tournament and user_id=p_user for update;
 if not found then raise exception 'NOT_MEMBER';end if;
 select delta into v_existing from public.fantasy_credit_ledger where tournament_id=p_tournament and user_id=p_user and event_key=p_event;
 if found then raise exception 'EVENT_ALREADY_PROCESSED';end if;
 select o.price into v_price from public.fantasy_market_offers o join public.sport_player_registry p on p.id=o.player_id where o.tournament_id=p_tournament and o.player_id=p_player and o.active and p.verified and p.fantasy_eligible for share of o,p;
 if not found then raise exception 'OFFER_UNAVAILABLE';end if;
 if exists(select 1 from public.fantasy_roster_assets where tournament_id=p_tournament and user_id=p_user and player_id=p_player) then raise exception 'PLAYER_ALREADY_OWNED';end if;
 if (select count(*) from public.fantasy_roster_assets where tournament_id=p_tournament and user_id=p_user)>=30 then raise exception 'ROSTER_FULL';end if;
 select coalesce(sum(delta),0) into v_balance from public.fantasy_credit_ledger where tournament_id=p_tournament and user_id=p_user;
 if v_balance<v_price then raise exception 'INSUFFICIENT_CREDITS';end if;
 insert into public.fantasy_roster_assets(tournament_id,user_id,player_id,purchase_price) values(p_tournament,p_user,p_player,v_price);
 insert into public.fantasy_credit_ledger(tournament_id,user_id,event_key,delta,reason) values(p_tournament,p_user,p_event,-v_price,'purchase');
 return v_balance-v_price;
end;$$;
revoke all on function fantasy_private.purchase_player(uuid,uuid,uuid,text) from public,anon,authenticated;
grant usage on schema fantasy_private to service_role;
grant execute on function fantasy_private.purchase_player(uuid,uuid,uuid,text) to service_role;
commit;