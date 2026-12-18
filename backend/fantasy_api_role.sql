begin;
-- Provision once by a database administrator. Login membership is deployment-specific.
do $role$ begin if not exists (select 1 from pg_roles where rolname='fantasy_api') then create role fantasy_api nologin noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls; end if; end $role$;
grant usage on schema fantasy to fantasy_api;
-- SECURITY INVOKER procedures require underlying privileges. RLS policies are
-- restricted to this trusted server role; end-user identity is checked by API/functions.
do $$
declare t text;
begin
 foreach t in array array['profiles','championships','players','leagues','league_championships','teams','roster','rounds','lineups','lineup_members','transactions','follows','blocks','reports','notifications','sessions','rate_windows','league_invites','team_scores','audit_log'] loop
 execute format('create policy api_server on fantasy.%I for all to fantasy_api using (true) with check (true)',t);
 end loop;
end $$;
grant select on fantasy.profiles,fantasy.championships,fantasy.players,fantasy.leagues,fantasy.league_championships,fantasy.teams,fantasy.roster,fantasy.rounds,fantasy.lineups,fantasy.lineup_members,fantasy.transactions,fantasy.follows,fantasy.blocks,fantasy.reports,fantasy.notifications,fantasy.sessions,fantasy.rate_windows,fantasy.league_invites,fantasy.team_scores to fantasy_api;
grant insert on fantasy.leagues,fantasy.league_championships,fantasy.teams,fantasy.roster,fantasy.lineups,fantasy.lineup_members,fantasy.transactions,fantasy.follows,fantasy.blocks,fantasy.reports,fantasy.notifications,fantasy.sessions,fantasy.rate_windows,fantasy.audit_log to fantasy_api;
grant update(version) on fantasy.leagues,fantasy.lineups to fantasy_api;
grant update(balance,version) on fantasy.teams to fantasy_api;
grant update(social_version) on fantasy.profiles to fantasy_api;
grant update(consumed_at) on fantasy.league_invites to fantasy_api;
grant update(revoked_at) on fantasy.sessions to fantasy_api;
grant update(window_start,hits) on fantasy.rate_windows to fantasy_api;
grant delete on fantasy.roster,fantasy.lineup_members,fantasy.follows,fantasy.blocks to fantasy_api;
-- Row locking requires UPDATE privilege even for SELECT FOR SHARE.
grant update(id) on fantasy.players,fantasy.rounds to fantasy_api;
grant usage on sequence fantasy.audit_log_id_seq to fantasy_api;
grant execute on function fantasy.market_mutate(uuid,uuid,uuid,text,bigint,uuid,text),fantasy.save_lineup(uuid,uuid,uuid,uuid[],uuid[],uuid,bigint,uuid,text),fantasy.create_league(uuid,text,text,uuid[],bigint,integer,integer,integer,jsonb,uuid,text),fantasy.join_league(uuid,uuid,text,bigint,uuid,text),fantasy.social_mutate(uuid,uuid,text,text,bigint,uuid,text),fantasy.reconcile_transaction(uuid,uuid),fantasy.record_rejection(uuid,uuid,text,text,bigint,text),fantasy.league_standings(uuid) to fantasy_api;
commit;
