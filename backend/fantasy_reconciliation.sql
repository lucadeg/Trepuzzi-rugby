begin;
create function fantasy.reconcile_transaction(p_user uuid,p_key uuid)
returns jsonb language plpgsql security invoker set search_path=pg_catalog,fantasy as $$
declare prior fantasy.transactions%rowtype;
begin
 if p_user is null or p_key is null then raise exception 'invalid request'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_user::text||':'||p_key::text,0));
 select * into prior from fantasy.transactions where user_id=p_user and idempotency_key=p_key;
 if not found then return jsonb_build_object('key',p_key,'status','unknown'); end if;
 return jsonb_build_object('key',p_key,'status',prior.status,'version',prior.version);
end $$;
revoke all on function fantasy.reconcile_transaction(uuid,uuid) from public,anon,authenticated;
-- Trusted server only: call after a definitive business rejection, never a transport error.
-- The shared advisory lock prevents a rejection receipt from overwriting a committed mutation.
create function fantasy.record_rejection(p_user uuid,p_key uuid,p_operation text,p_hash text,p_version bigint,p_code text)
returns jsonb language plpgsql security invoker set search_path=pg_catalog,fantasy as $$
declare prior fantasy.transactions%rowtype; result jsonb;
begin
 if p_user is null or p_key is null or p_operation is null or p_operation not in ('buy','sell','lineup.save','league.create','league.join') or p_hash is null or p_hash !~ '^[0-9a-f]{64}$' or p_version is null or p_version<0 or p_code is null or p_code !~ '^[A-Z_]{1,64}$' then raise exception 'invalid rejection'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_user::text||':'||p_key::text,0));
 select * into prior from fantasy.transactions where user_id=p_user and idempotency_key=p_key;
 if found then
 if prior.operation<>p_operation or prior.request_hash<>p_hash then raise exception 'idempotency conflict'; end if;
 return prior.response;
 end if;
 result:=jsonb_build_object('ok',false,'version',p_version,'code',p_code);
 insert into fantasy.transactions(user_id,idempotency_key,operation,request_hash,status,version,response) values(p_user,p_key,p_operation,p_hash,'rejected',p_version,result);
 return result;
end $$;
revoke all on function fantasy.record_rejection(uuid,uuid,text,text,bigint,text) from public,anon,authenticated;
commit;
