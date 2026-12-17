begin;
create table public.platform_notifications(
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 event_id uuid not null references public.platform_events(id),
 category text not null check(category in ('fantasy','social','system')),
 message_code text not null check(message_code in ('PLAYER_PURCHASED','LINEUP_SUBMITTED')),
 created_at timestamptz not null default clock_timestamp(),
 read_at timestamptz,
 unique(user_id,event_id)
);
create index platform_notifications_inbox on public.platform_notifications(user_id,created_at desc,id);
alter table public.platform_notifications enable row level security;
revoke all on public.platform_notifications from public,anon,authenticated,service_role;
grant select on public.platform_notifications to authenticated;
create policy notification_owner_read on public.platform_notifications for select to authenticated using(user_id=(select auth.uid()));
create function public.mark_platform_notification_read(p_id uuid)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'AUTH_REQUIRED';end if;
 update public.platform_notifications set read_at=coalesce(read_at,clock_timestamp()) where id=p_id and user_id=auth.uid();
 return found;
end;$$;
revoke all on function public.mark_platform_notification_read(uuid) from public,anon,authenticated,service_role;
grant execute on function public.mark_platform_notification_read(uuid) to authenticated;
create function fantasy_private.notify_fantasy_projection()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.platform_notifications(user_id,event_id,category,message_code)
 values(new.user_id,new.event_id,'fantasy',case new.event_type when 'fantasy.player.purchased' then 'PLAYER_PURCHASED' when 'fantasy.lineup.submitted' then 'LINEUP_SUBMITTED' end)
 on conflict(user_id,event_id) do nothing;
 return new;
end;$$;
revoke all on function fantasy_private.notify_fantasy_projection() from public,anon,authenticated,service_role;
create trigger notify_fantasy_projection after insert on fantasy_private.fantasy_activity_projection for each row execute function fantasy_private.notify_fantasy_projection();
commit;
