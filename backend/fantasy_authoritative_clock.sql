begin;
create table public.sport_match_clock(
 match_id uuid primary key references public.sport_match_registry(id),
 game_second integer not null check(game_second between 0 and 14400),
 revision bigint not null check(revision>0),
 source_event_key text not null unique,
 observed_at timestamptz not null,
 received_at timestamptz not null default clock_timestamp(),
 running boolean not null default false
);
alter table public.sport_match_clock enable row level security;
revoke all on public.sport_match_clock from public,anon,authenticated,service_role;
grant select,insert,update on public.sport_match_clock to service_role;
create function fantasy_private.activate_card_from_clock(p_inventory uuid,p_lineup uuid,p_player uuid,p_user uuid,p_event text) returns uuid language plpgsql security invoker set search_path='' as $$
declare v_match uuid; v_clock public.sport_match_clock%rowtype;
begin
 select r.match_id into v_match from public.fantasy_tournament_lineups l join public.fantasy_tournament_rounds r on r.id=l.round_id where l.id=p_lineup and l.user_id=p_user;
 if not found then raise exception 'LINEUP_NOT_OWNED';end if;
 select * into v_clock from public.sport_match_clock where match_id=v_match for share;
 if not found then raise exception 'CLOCK_UNAVAILABLE';end if;
 if not v_clock.running then raise exception 'CLOCK_STOPPED';end if;
 if v_clock.observed_at>clock_timestamp() or v_clock.received_at>clock_timestamp() or clock_timestamp()-v_clock.observed_at>interval '5 seconds' or clock_timestamp()-v_clock.received_at>interval '5 seconds' then raise exception 'CLOCK_STALE';end if;
 return fantasy_private.activate_tournament_card(p_inventory,p_lineup,p_player,p_user,v_clock.game_second,p_event);
end;$$;
revoke all on function fantasy_private.activate_card_from_clock(uuid,uuid,uuid,uuid,text) from public,anon,authenticated,service_role;
revoke all on function fantasy_private.activate_tournament_card(uuid,uuid,uuid,uuid,integer,text) from public,anon,authenticated,service_role;
-- Both functions remain gated until trusted ingestion, atomic consumption and authorization are tested.
commit;