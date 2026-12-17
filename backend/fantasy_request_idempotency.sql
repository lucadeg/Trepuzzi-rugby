begin;
create table fantasy_private.request_receipts(
 user_id uuid not null references auth.users(id),
 command text not null check(command in ('purchase','submitLineup')),
 request_key text not null check(request_key ~ '^[A-Za-z0-9:_-]{1,128}$'),
 payload jsonb not null,
 response jsonb,
 created_at timestamptz not null default now(),
 primary key(user_id,command,request_key)
);
alter table fantasy_private.request_receipts enable row level security;
revoke all on fantasy_private.request_receipts from public,anon,authenticated;
grant select,insert,update on fantasy_private.request_receipts to service_role;
create function fantasy_private.execute_request(p_user uuid,p_command text,p_key text,p_payload jsonb)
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
 v_response:=jsonb_build_object('balance',fantasy_private.purchase_player((p_payload->>'tournamentId')::uuid,p_user,(p_payload->>'playerId')::uuid,p_key));
 when 'submitLineup' then
 v_response:=jsonb_build_object('id',fantasy_private.submit_lineup((p_payload->>'roundId')::uuid,p_user,p_payload->'picks'));
 end case;
 update fantasy_private.request_receipts set response=v_response where user_id=p_user and command=p_command and request_key=p_key;
 return v_response;
end;$$;
revoke all on function fantasy_private.execute_request(uuid,text,text,jsonb) from public,anon,authenticated;
grant execute on function fantasy_private.execute_request(uuid,text,text,jsonb) to service_role;
commit;
