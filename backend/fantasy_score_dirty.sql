begin;
create table fantasy_private.score_dirty_rounds(
 round_id uuid primary key references public.fantasy_tournament_rounds(id),
 generation bigint not null default 1 check(generation>0),
 changed_at timestamptz not null default clock_timestamp()
);
alter table fantasy_private.score_dirty_rounds enable row level security;
revoke all on fantasy_private.score_dirty_rounds from public,anon,authenticated,service_role;
create function fantasy_private.mark_score_action_dirty() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 insert into fantasy_private.score_dirty_rounds(round_id)
 select id from public.fantasy_tournament_rounds where match_id=new.match_id
 on conflict(round_id) do update set generation=fantasy_private.score_dirty_rounds.generation+1,changed_at=clock_timestamp();
 return new;
end;$$;
revoke all on function fantasy_private.mark_score_action_dirty() from public,anon,authenticated,service_role;
create trigger score_action_dirty after insert on public.sport_match_actions for each row execute function fantasy_private.mark_score_action_dirty();
create function fantasy_private.mark_score_card_dirty() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 insert into fantasy_private.score_dirty_rounds(round_id)
 select round_id from public.fantasy_tournament_lineups where id=new.lineup_id
 on conflict(round_id) do update set generation=fantasy_private.score_dirty_rounds.generation+1,changed_at=clock_timestamp();
 return new;
end;$$;
revoke all on function fantasy_private.mark_score_card_dirty() from public,anon,authenticated,service_role;
create trigger score_card_dirty after insert on public.fantasy_tournament_card_activations for each row execute function fantasy_private.mark_score_card_dirty();
commit;
