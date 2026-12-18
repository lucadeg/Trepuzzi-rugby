begin;
-- Il servizio di gioco legge calendario e club per le partite programmate di Turbo
-- (backend/treputium-scheduled-match.mjs). Sola lettura, solo per il ruolo di servizio.
grant select on public.sport_seasons, public.sport_competitions, public.sport_clubs to service_role;
commit;
