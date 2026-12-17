begin;
-- Only names of verified market players or players already in the caller's roster.
grant select(id,display_name,verified,fantasy_eligible) on public.sport_player_registry to authenticated;
create policy fantasy_member_player_names on public.sport_player_registry for select to authenticated using (
 exists(select 1 from public.fantasy_roster_assets r where r.player_id=sport_player_registry.id and r.user_id=(select auth.uid()))
 or (verified and fantasy_eligible and exists(select 1 from public.fantasy_market_offers o where o.player_id=sport_player_registry.id and o.active))
);
create function public.fantasy_market_snapshot(p_tournament uuid,p_offset integer default 0)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare v_user uuid:=auth.uid(); v_status text;
begin
 if v_user is null or not exists(select 1 from public.fantasy_tournament_members m where m.tournament_id=p_tournament and m.user_id=v_user) then
  raise exception 'NOT_MEMBER' using errcode='42501';
 end if;
 if p_offset is null or p_offset<0 or p_offset>1000000 then raise exception 'INVALID_OFFSET' using errcode='22023';end if;
 select status into strict v_status from public.fantasy_tournaments where id=p_tournament;
 return jsonb_build_object(
 'tournament_id',p_tournament,'status',v_status,
 'balance',(select coalesce(sum(delta),0)::text from public.fantasy_credit_ledger where tournament_id=p_tournament and user_id=v_user),
 'market',coalesce((select jsonb_agg(to_jsonb(x) order by x.player_id) from (
 select o.player_id,p.display_name,o.price::text as price,exists(select 1 from public.fantasy_roster_assets r where r.tournament_id=p_tournament and r.user_id=v_user and r.player_id=o.player_id) as owned
 from public.fantasy_market_offers o join public.sport_player_registry p on p.id=o.player_id
 where o.tournament_id=p_tournament and o.active and p.verified and p.fantasy_eligible order by o.player_id limit 25 offset p_offset
 ) x),'[]'::jsonb),
 'roster',coalesce((select jsonb_agg(to_jsonb(x) order by x.player_id) from (
 select r.player_id,p.display_name,r.purchase_price::text as purchase_price from public.fantasy_roster_assets r join public.sport_player_registry p on p.id=r.player_id where r.tournament_id=p_tournament and r.user_id=v_user order by r.player_id
 ) x),'[]'::jsonb),
 'ledger',coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at desc,x.id desc) from (
 select id,delta::text as delta,reason,created_at from public.fantasy_credit_ledger where tournament_id=p_tournament and user_id=v_user order by created_at desc,id desc limit 20
 ) x),'[]'::jsonb));
end;$$;
revoke all on function public.fantasy_market_snapshot(uuid,integer) from public,anon,authenticated;
grant execute on function public.fantasy_market_snapshot(uuid,integer) to authenticated;
commit;
