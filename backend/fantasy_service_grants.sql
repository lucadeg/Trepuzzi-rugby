begin;
-- Explicit minimum privileges for security-invoker market and lineup functions.
grant select,update on public.fantasy_tournaments,public.fantasy_tournament_members,public.fantasy_market_offers,public.sport_player_registry,public.fantasy_tournament_rounds to service_role;
grant select,insert on public.fantasy_credit_ledger,public.fantasy_roster_assets,public.fantasy_tournament_lineups,public.fantasy_tournament_picks to service_role;
commit;
