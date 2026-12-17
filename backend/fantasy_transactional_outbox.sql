begin;
create function fantasy_private.emit_receipt_event() returns trigger
language plpgsql security definer set search_path='' as $$
declare v_id uuid; v_type text; v_aggregate uuid;
begin
 if old.response is not null or new.response is null then return new; end if;
 case new.command
 when 'purchase' then v_type:='fantasy.player.purchased';v_aggregate:=(new.payload->>'tournamentId')::uuid;
 when 'submitLineup' then v_type:='fantasy.lineup.submitted';v_aggregate:=(new.response->>'id')::uuid;
 else raise exception 'UNSUPPORTED_OUTBOX_COMMAND';
 end case;
 insert into public.platform_events(event_key,event_type,aggregate_id,schema_version,payload,occurred_at)
 values(new.user_id::text||':'||new.command||':'||new.request_key,v_type,v_aggregate,1,
 jsonb_build_object('userId',new.user_id,'requestKey',new.request_key,'command',new.command,'input',new.payload,'result',new.response),clock_timestamp())
 returning id into v_id;
 insert into public.platform_event_deliveries(event_id,consumer) values(v_id,'fantasy_projection');
 return new;
end;$$;
revoke all on function fantasy_private.emit_receipt_event() from public,anon,authenticated,service_role;
create trigger fantasy_receipt_outbox after update of response on fantasy_private.request_receipts
for each row execute function fantasy_private.emit_receipt_event();
commit;
