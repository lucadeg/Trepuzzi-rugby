begin;
create table public.fantasy_tournament_rounds(
 id uuid primary key default gen_random_uuid(),tournament_id uuid not null references public.fantasy_tournaments(id),match_id uuid not null references public.sport_match_registry(id),locks_at timestamptz not null,unique(tournament_id,match_id),unique(id,tournament_id));
create table public.fantasy_tournament_lineups(
 id uuid primary key default gen_random_uuid(),round_id uuid not null,tournament_id uuid not null,user_id uuid not null,revision integer not null check(revision>0),submitted_at timestamptz not null default now(),foreign key(round_id,tournament_id) references public.fantasy_tournament_rounds(id,tournament_id),foreign key(tournament_id,user_id) references public.fantasy_tournament_members(tournament_id,user_id),unique(round_id,user_id,revision),unique(id,tournament_id,user_id));
create table public.fantasy_tournament_picks(
 lineup_id uuid not null,tournament_id uuid not null,user_id uuid not null,player_id uuid not null,slot integer not null check(slot between 1 and 30),captain boolean not null default false,primary key(lineup_id,slot),unique(lineup_id,player_id),foreign key(lineup_id,tournament_id,user_id) references public.fantasy_tournament_lineups(id,tournament_id,user_id),foreign key(tournament_id,user_id,player_id) references public.fantasy_roster_assets(tournament_id,user_id,player_id));
create unique index tournament_one_captain on public.fantasy_tournament_picks(lineup_id) where captain;
alter table public.fantasy_tournament_rounds enable row level security;
alter table public.fantasy_tournament_lineups enable row level security;
alter table public.fantasy_tournament_picks enable row level security;
revoke all on public.fantasy_tournament_rounds,public.fantasy_tournament_lineups,public.fantasy_tournament_picks from public,anon,authenticated;
grant select on public.fantasy_tournament_rounds,public.fantasy_tournament_lineups,public.fantasy_tournament_picks to authenticated;
create policy member_rounds on public.fantasy_tournament_rounds for select to authenticated using(exists(select 1 from public.fantasy_tournament_members m where m.tournament_id=fantasy_tournament_rounds.tournament_id and m.user_id=auth.uid()));
create policy own_tournament_lineups on public.fantasy_tournament_lineups for select to authenticated using(user_id=auth.uid());
create policy own_tournament_picks on public.fantasy_tournament_picks for select to authenticated using(user_id=auth.uid());
commit;