begin;
create table public.platform_notification_preferences(
 user_id uuid primary key references auth.users(id) on delete cascade,
 fantasy_enabled boolean not null default true,
 social_enabled boolean not null default false
);
alter table public.platform_notification_preferences enable row level security;
revoke all on public.platform_notification_preferences from public,anon,authenticated,service_role;
grant select on public.platform_notification_preferences to authenticated;
create policy notification_preferences_owner on public.platform_notification_preferences for select to authenticated using(user_id=(select auth.uid()));
create function public.set_notification_preferences(p_fantasy boolean,p_social boolean)
returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'AUTH_REQUIRED';end if;
 if p_fantasy is null or p_social is null then raise exception 'INVALID_INPUT';end if;
 insert into public.platform_notification_preferences(user_id,fantasy_enabled,social_enabled) values(auth.uid(),p_fantasy,p_social)
 on conflict(user_id) do update set fantasy_enabled=excluded.fantasy_enabled,social_enabled=excluded.social_enabled;
end;$$;
create or replace function fantasy_private.notify_fantasy_projection()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if exists(select 1 from public.platform_notification_preferences p where p.user_id=new.user_id and not p.fantasy_enabled) then return new;end if;
 insert into public.platform_notifications(user_id,event_id,category,message_code)
 values(new.user_id,new.event_id,'fantasy',case new.event_type when 'fantasy.player.purchased' then 'PLAYER_PURCHASED' when 'fantasy.lineup.submitted' then 'LINEUP_SUBMITTED' end)
 on conflict(user_id,event_id) do nothing;
 return new;
end;$$;
create function public.notification_unread_count()
returns bigint language sql security invoker set search_path='' as $$
 select count(*) from public.platform_notifications where user_id=auth.uid() and read_at is null;
$$;
create function public.mark_notifications_read(p_through timestamptz)
returns integer language plpgsql security definer set search_path='' as $$
declare n integer;
begin
 if auth.uid() is null then raise exception 'AUTH_REQUIRED';end if;
 if p_through is null or not isfinite(p_through) or p_through>clock_timestamp() then raise exception 'INVALID_INPUT';end if;
 with selected as (select id from public.platform_notifications where user_id=auth.uid() and read_at is null and created_at<=p_through order by created_at,id limit 500 for update skip locked)
 update public.platform_notifications n set read_at=clock_timestamp() from selected s where n.id=s.id;
 get diagnostics n=row_count;return n;
end;$$;
revoke all on function public.set_notification_preferences(boolean,boolean),public.notification_unread_count(),public.mark_notifications_read(timestamptz) from public,anon,authenticated,service_role;
grant execute on function public.set_notification_preferences(boolean,boolean),public.notification_unread_count(),public.mark_notifications_read(timestamptz) to authenticated;
create index platform_notifications_unread on public.platform_notifications(user_id,created_at,id) where read_at is null;
commit;
