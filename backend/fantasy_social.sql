begin;
alter table fantasy.profiles add column social_version bigint not null default 0 check(social_version>=0);
create function fantasy.social_mutate(p_user uuid,p_target uuid,p_action text,p_reason text,p_version bigint,p_key uuid,p_hash text)
returns jsonb language plpgsql security invoker set search_path=pg_catalog,fantasy as $$
declare prior fantasy.transactions%rowtype; v bigint; result jsonb; op text;
begin
 if p_user is null or p_target is null or p_user=p_target or p_action is null or p_action not in ('follow','unfollow','block','unblock','report') or p_version is null or p_version<0 or p_key is null or p_hash is null or p_hash !~ '^[0-9a-f]{64}$' then raise exception 'invalid request'; end if;
 if p_action='report' and (p_reason is null or p_reason not in ('spam','abuse','impersonation')) then raise exception 'invalid reason'; end if;
 op:='community.'||p_action;
 perform pg_advisory_xact_lock(hashtextextended(p_user::text||':'||p_key::text,0));
 select * into prior from fantasy.transactions where user_id=p_user and idempotency_key=p_key;
 if found then
 if prior.operation<>op or prior.request_hash<>p_hash then raise exception 'idempotency conflict'; end if;
 return prior.response;
 end if;
 perform 1 from fantasy.profiles where user_id in (p_user,p_target) order by user_id for update;
 if not exists(select 1 from fantasy.profiles where user_id=p_target) then raise exception 'profile unavailable'; end if;
 select social_version into v from fantasy.profiles where user_id=p_user;
 if not found or v<>p_version then raise exception 'version conflict'; end if;
 case p_action
 when 'follow' then
 if exists(select 1 from fantasy.blocks where (actor_id=p_user and target_id=p_target) or (actor_id=p_target and target_id=p_user)) then raise exception 'profile unavailable'; end if;
 insert into fantasy.follows(actor_id,target_id) values(p_user,p_target) on conflict do nothing;
 if found then insert into fantasy.notifications(user_id,message) values(p_target,'Hai un nuovo follower'); end if;
 when 'unfollow' then delete from fantasy.follows where actor_id=p_user and target_id=p_target;
 when 'block' then
 insert into fantasy.blocks(actor_id,target_id) values(p_user,p_target) on conflict do nothing;
 delete from fantasy.follows where (actor_id=p_user and target_id=p_target) or (actor_id=p_target and target_id=p_user);
 when 'unblock' then delete from fantasy.blocks where actor_id=p_user and target_id=p_target;
 when 'report' then
 if exists(select 1 from fantasy.reports where actor_id=p_user and target_id=p_target and reason=p_reason and status='pending') then raise exception 'report already pending'; end if;
 insert into fantasy.reports(actor_id,target_id,reason) values(p_user,p_target,p_reason);
 end case;
 update fantasy.profiles set social_version=social_version+1 where user_id=p_user returning social_version into v;
 if p_action='block' then update fantasy.profiles set social_version=social_version+1 where user_id=p_target; end if;
 result:=jsonb_build_object('ok',true,'version',v);
 insert into fantasy.transactions(user_id,idempotency_key,operation,request_hash,status,version,response) values(p_user,p_key,op,p_hash,'committed',v,result);
 insert into fantasy.audit_log(actor_id,operation,entity_id) values(p_user,op,p_target);
 return result;
end $$;
revoke all on function fantasy.social_mutate(uuid,uuid,text,text,bigint,uuid,text) from public,anon,authenticated;
commit;
