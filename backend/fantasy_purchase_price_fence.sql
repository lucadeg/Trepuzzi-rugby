begin;
create function fantasy_private.purchase_player(p_tournament uuid,p_user uuid,p_player uuid,p_event text,p_expected_price bigint) returns bigint language plpgsql security invoker set search_path='' as $$
declare v_price bigint;v_balance bigint;v_status text;v_existing bigint;
begin
 if p_expected_price is null or p_expected_price not between 1 and 100000000 then raise exception 'INVALID_EXPECTED_PRICE';end if;
 if p_event is null or length(p_event) not between 1 and 200 then raise exception 'INVALID_EVENT_KEY';end if;
 select status into v_status from public.fantasy_tournaments where id=p_tournament for share;
 if not found or v_status not in ('registration','active') then raise exception 'MARKET_CLOSED';end if;
 perform 1 from public.fantasy_tournament_members where tournament_id=p_tournament and user_id=p_user for update;
 if not found then raise exception 'NOT_MEMBER';end if;
 select delta into v_existing from public.fantasy_credit_ledger where tournament_id=p_tournament and user_id=p_user and event_key=p_event;
 if found then raise exception 'EVENT_ALREADY_PROCESSED';end if;
 select o.price into v_price from public.fantasy_market_offers o join public.sport_player_registry p on p.id=o.player_id where o.tournament_id=p_tournament and o.player_id=p_player and o.active and p.verified and p.fantasy_eligible for share of o,p;
 if not found then raise exception 'OFFER_UNAVAILABLE';end if;
 if v_price<>p_expected_price then raise exception 'PRICE_CHANGED';end if;
 if exists(select 1 from public.fantasy_roster_assets where tournament_id=p_tournament and user_id=p_user and player_id=p_player) then raise exception 'PLAYER_ALREADY_OWNED';end if;
 if (select count(*) from public.fantasy_roster_assets where tournament_id=p_tournament and user_id=p_user)>=30 then raise exception 'ROSTER_FULL';end if;
 select coalesce(sum(delta),0) into v_balance from public.fantasy_credit_ledger where tournament_id=p_tournament and user_id=p_user;
 if v_balance<v_price then raise exception 'INSUFFICIENT_CREDITS';end if;
 insert into public.fantasy_roster_assets(tournament_id,user_id,player_id,purchase_price) values(p_tournament,p_user,p_player,v_price);
 insert into public.fantasy_credit_ledger(tournament_id,user_id,event_key,delta,reason) values(p_tournament,p_user,p_event,-v_price,'purchase');
 return v_balance-v_price;
end;$$;
revoke all on function fantasy_private.purchase_player(uuid,uuid,uuid,text,bigint) from public,anon,authenticated;
grant execute on function fantasy_private.purchase_player(uuid,uuid,uuid,text,bigint) to service_role;
revoke execute on function fantasy_private.purchase_player(uuid,uuid,uuid,text) from service_role;
create or replace function fantasy_private.execute_request(p_user uuid,p_command text,p_key text,p_payload jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare v_payload jsonb;v_response jsonb;
begin
 if p_user is null or p_command is null or p_command not in ('purchase','submitLineup') or p_key is null or p_key !~ '^[A-Za-z0-9:_-]{1,128}$' or jsonb_typeof(p_payload) is distinct from 'object' then raise exception 'INVALID_INPUT';end if;
 insert into fantasy_private.request_receipts(user_id,command,request_key,payload) values(p_user,p_command,p_key,p_payload) on conflict do nothing;
 select payload,response into strict v_payload,v_response from fantasy_private.request_receipts where user_id=p_user and command=p_command and request_key=p_key for update;
 if v_payload is distinct from p_payload then raise exception 'IDEMPOTENCY_CONFLICT';end if;
 if v_response is not null then return v_response;end if;
 case p_command
 when 'purchase' then
 if jsonb_typeof(p_payload->'expectedPrice') is distinct from 'number' then raise exception 'INVALID_EXPECTED_PRICE';end if;
 if (p_payload->>'expectedPrice')::numeric not between 1 and 100000000 or mod((p_payload->>'expectedPrice')::numeric,1)<>0 then raise exception 'INVALID_EXPECTED_PRICE';end if;
 v_response:=jsonb_build_object('balance',fantasy_private.purchase_player((p_payload->>'tournamentId')::uuid,p_user,(p_payload->>'playerId')::uuid,p_key,(p_payload->>'expectedPrice')::bigint));
 when 'submitLineup' then
 v_response:=jsonb_build_object('id',fantasy_private.submit_lineup((p_payload->>'roundId')::uuid,p_user,p_payload->'picks'));
 end case;
 update fantasy_private.request_receipts set response=v_response where user_id=p_user and command=p_command and request_key=p_key;
 return v_response;
end;$$;
-- Versioned entrypoint prevents old schemas silently ignoring the price.
create function fantasy_private.execute_quoted_purchase(p_user uuid,p_command text,p_key text,p_payload jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
begin
 if p_command is distinct from 'purchase' or jsonb_typeof(p_payload->'expectedPrice') is distinct from 'number' then raise exception 'INVALID_EXPECTED_PRICE';end if;
 return fantasy_private.execute_request(p_user,p_command,p_key,p_payload);
end;$$;
revoke all on function fantasy_private.execute_quoted_purchase(uuid,text,text,jsonb) from public,anon,authenticated;
grant execute on function fantasy_private.execute_quoted_purchase(uuid,text,text,jsonb) to service_role;
commit;
