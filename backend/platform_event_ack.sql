begin;
create function fantasy_private.finish_event(p_event uuid,p_consumer text,p_token uuid,p_success boolean,p_error text default null)
returns text language plpgsql security definer set search_path='' as $$
declare v_attempts integer;v_status text;
begin
 if p_event is null or p_token is null or p_consumer is distinct from 'fantasy_projection' or p_success is null or (not p_success and (p_error is null or p_error !~ '^[A-Z0-9_]{1,64}$')) then raise exception 'INVALID_INPUT';end if;
 select d.attempts into v_attempts from public.platform_event_deliveries d where d.event_id=p_event and d.consumer=p_consumer and d.status='processing' and d.lease_token=p_token and d.lease_until>clock_timestamp() for update;
 if not found then raise exception 'EVENT_LEASE_LOST';end if;
 v_status:=case when p_success then 'completed' when v_attempts>=5 then 'dead_letter' else 'failed' end;
 update public.platform_event_deliveries d set status=v_status,lease_token=null,lease_until=null,error_code=case when p_success then null else p_error end,next_attempt_at=clock_timestamp()+make_interval(secs=>case when v_status='failed' then least(300,5*(1 << greatest(0,v_attempts-1))) else 0 end)
 where d.event_id=p_event and d.consumer=p_consumer and d.lease_token=p_token and d.lease_until>clock_timestamp();
 if not found then raise exception 'EVENT_LEASE_LOST';end if;
 return v_status;
end;$$;
revoke all on function fantasy_private.finish_event(uuid,text,uuid,boolean,text) from public,anon,authenticated;
grant execute on function fantasy_private.finish_event(uuid,text,uuid,boolean,text) to service_role;
revoke insert,update on public.platform_event_deliveries from service_role;
commit;
